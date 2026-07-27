"use strict";

process.env.UV_THREADPOOL_SIZE = "128";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
process.env.NODE_NO_WARNINGS = "1";

try { require("v8").setFlagsFromString("--max-semi-space-size=256 --max-old-space-size=4096"); } catch {}

Buffer.poolSize = 65536;

const tls  = require("tls");
const WS   = require("ws");
const os   = require("os");
const h2   = require("http2");
const cr   = require("crypto");
const fs   = require("fs");
const path = require("path");

const GraceManager              = require("./grace");
const MfaManager                = require("./mfaManager");
const { checkVanityStatus, checkVanitySet } = require("./vanity");

try { os.setPriority(process.pid, -20); } catch {}

const sl = 2, el = 2;
const BD = { b: 492532, n: 74661, v: "1.0.816", ch: "stable" };
const EV = "37.6.0", CV = "138.0.7204.251";
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/${BD.v} Chrome/${CV} Electron/${EV} Safari/537.36`;

const TLS_CFG = Object.freeze({
    minVersion: "TLSv1.3", maxVersion: "TLSv1.3",
    honorCipherOrder: true, rejectUnauthorized: false,
    ecdhCurve: "X25519:P-256:P-384"
});
const H2_SETTINGS = Object.freeze({
    enablePush: false, enableConnectProtocol: false,
    headerTableSize: 65536, initialWindowSize: 6291456,
    maxFrameSize: 16384, maxHeaderListSize: 262144
});

const HB_BUF           = Buffer.from('{"op":1,"d":null}');
const GUILD_UPDATE_BUF = Buffer.from('"t":"GUILD_UPDATE"');
const GUILD_DELETE_BUF = Buffer.from('"t":"GUILD_DELETE"');
const READY_BUF        = Buffer.from('"t":"READY"');
const T_MARKER         = Buffer.from('"t":"');
const ID_MARKER        = Buffer.from('"id":"');

function uuid() {
    return cr.randomUUID ? cr.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
        });
}

function gid() {
    const ts = BigInt(Date.now() - 1420070400000) << 22n;
    const sf = ts
        | (BigInt(Math.floor(Math.random() * 31)) << 17n)
        | (BigInt(Math.floor(Math.random() * 31)) << 12n)
        | BigInt(Math.floor(Math.random() * 4095));
    return `${sf}.${cr.randomBytes(20).toString("base64").replace(/[+/=]/g, c => c === "+" ? "a" : c === "/" ? "b" : "").slice(0, 27)}`;
}

class SniperEngine {
    constructor(opts = {}) {
        this.token       = opts.token;
        this.extraTokens = (opts.extraTokens || []).filter(t => t && !t.startsWith("EKSTRA"));
        this.guildId     = opts.guildId;
        this.onClaim     = opts.onClaim || (() => {});
        this.onLog       = opts.onLog   || ((m) => console.log(m));

        this.g  = new Map();
        this.gr = new Map();
        this.se = new Array(el);
        this.so = new Array(sl);

        this.attempts      = new Map();
        this._guildVanities = null;
        this._destroyed    = false;
        this._ws1 = null;
        this._ws2 = null;
        this._pollTimers   = new Map();

        this._X_SUPER = this._makeXSuper();

        this._grace = new GraceManager((code) => {
            const rd = this.gr.get(this.guildId);
            if (!rd || this._destroyed) return;
            this._fireAllTls(rd.tlsBuffer);
            this._fireAllH2(rd.h2Headers, rd.payload);
            this.onLog(`[GRACE] Fire: ${code}`);
            let count = 0;
            const end = Date.now() + 20;
            const iv = setInterval(() => {
                if (this._destroyed || Date.now() >= end || count++ >= 30) { clearInterval(iv); return; }
                this._fireAllTls(rd.tlsBuffer);
                this._fireAllH2(rd.h2Headers, rd.payload);
            }, 1);
        });

        this._mfa = new MfaManager((token) => {
            this.onLog(`[MFA] Token yüklendi: ${token.slice(0, 15)}...`);
            this._updatePreparedRequests();
        });
    }

    _makeXSuper() {
        return Buffer.from(JSON.stringify({
            os: "Windows", browser: "Discord Client", release_channel: BD.ch,
            client_version: BD.v, os_version: "10.0.19045",
            os_arch: "x64", app_arch: "x64", system_locale: "tr",
            has_client_mods: false,
            client_launch_id: uuid(),
            browser_user_agent: UA,
            browser_version: EV,
            os_sdk_version: "19045",
            client_build_number: BD.b,
            native_build_number: BD.n,
            client_event_source: null,
            launch_signature: uuid(),
            client_heartbeat_session_id: uuid(),
            client_app_state: "focused"
        })).toString("base64");
    }

    _prepareRequest(vanityCode) {
        const mfaToken = this._mfa.get();
        const payload  = `{"code":"${vanityCode}"}`;
        const payloadBuf = Buffer.from(payload);
        const rawStr =
            `PATCH /api/v9/guilds/${this.guildId}/vanity-url HTTP/1.1\r\n` +
            `Host: discord.com\r\n` +
            `Authorization: ${this.token}\r\n` +
            `Content-Type: application/json\r\n` +
            `User-Agent: ${UA}\r\n` +
            `X-Super-Properties: ${this._X_SUPER}\r\n` +
            `X-Discord-MFA-Authorization: ${mfaToken}\r\n` +
            `Content-Length: ${payloadBuf.length}\r\n\r\n` +
            payload;
        const h2Headers = {
            ":method": "PATCH",
            ":path": `/api/v9/guilds/${this.guildId}/vanity-url`,
            ":authority": "discord.com",
            "authorization": this.token,
            "content-type": "application/json",
            "user-agent": UA,
            "x-super-properties": this._X_SUPER,
            "x-discord-mfa-authorization": mfaToken
        };
        return Object.freeze({ payload: payloadBuf, vanityCode, tlsBuffer: Buffer.from(rawStr), h2Headers });
    }

    _updatePreparedRequests() {
        for (const [guildId, vanityCode] of this.g) {
            this.gr.set(guildId, this._prepareRequest(vanityCode));
        }
        this._rebuildFastPath();
    }

    _rebuildFastPath() {
        if (!this._fastIdMap) { this._fastIdMap = new Map(); this._fastVanityMap = new Map(); }
        this._fastIdMap.clear();
        this._fastVanityMap.clear();
        for (const [guildId, vanityCode] of this.g) {
            this._fastIdMap.set(guildId, guildId);
            this._fastVanityMap.set(guildId, Buffer.from(`"vanity_url_code":"${vanityCode}"`));
        }
    }

    _makeH2Socket() {
        const s = tls.connect({ host: "discord.com", port: 443, servername: "discord.com", ALPNProtocols: ["h2"], ...TLS_CFG });
        s.setNoDelay(true); s.setKeepAlive(true, 5000);
        return s;
    }

    _makeH2Session(i) {
        const s = h2.connect("https://discord.com", { createConnection: () => this._makeH2Socket(), settings: H2_SETTINGS, ...TLS_CFG });
        s.on("error", () => {});
        s.on("goaway", () => {});
        s.on("close", () => { if (this._destroyed) return; s.removeAllListeners(); queueMicrotask(() => { this.se[i] = this._makeH2Session(i); }); });
        return s;
    }

    _makeTlsSocket(i) {
        const s = tls.connect({ host: "discord.com", port: 443, servername: "discord.com", ALPNProtocols: ["http/1.1"], keepAlive: true, handshakeTimeout: 500, ...TLS_CFG });
        s.setNoDelay(true); s.setKeepAlive(true, 5000);
        s.on("error", () => {}); s.on("end", () => {});
        s.on("close", () => { if (this._destroyed) return; s.removeAllListeners(); queueMicrotask(() => { this.so[i] = this._makeTlsSocket(i); }); });
        return s;
    }

    _fireAllTls(buf) {
        for (let i = 0; i < sl; i++) {
            const s = this.so[i];
            if (s?.writable && !s.destroyed) s.write(buf);
        }
        if (this._extraSo) {
            for (const sockets of this._extraSo) {
                for (let i = 0; i < sl; i++) {
                    const s = sockets[i];
                    if (s?.writable && !s.destroyed) s.write(buf);
                }
            }
        }
    }

    _fireAllH2(hdr, pl) {
        for (let i = 0; i < el; i++) {
            const s = this.se[i];
            if (s && !s.destroyed) { try { s.request(hdr).end(pl); } catch {} }
        }
        if (this._extraSe && this._extraReqs) {
            for (let t = 0; t < this._extraSe.length; t++) {
                const headers = this._extraReqs[t];
                if (!headers) continue;
                for (let i = 0; i < el; i++) {
                    const s = this._extraSe[t][i];
                    if (s && !s.destroyed) { try { s.request(headers).end(pl); } catch {} }
                }
            }
        }
    }

    _rawScan(data) {
        const isUpdate = data.includes(GUILD_UPDATE_BUF);
        if (!isUpdate && !data.includes(GUILD_DELETE_BUF)) return;

        const idMarkerIdx = data.indexOf(ID_MARKER);
        if (idMarkerIdx === -1) return;
        const start   = idMarkerIdx + 6;
        const end     = data.indexOf(34, start);
        if (end === -1) return;
        const guildId = data.toString("utf8", start, end);

        if (!this._guildVanities) return;
        const oldVanity = this._guildVanities.get(guildId);
        if (!oldVanity) return;

        const activeTargets = [...this.g.values()].filter(Boolean);
        if (!activeTargets.includes(oldVanity)) return;

        if (isUpdate) {
            const vKey = Buffer.from(`"vanity_url_code":"${oldVanity}"`);
            if (data.includes(vKey)) return;
        }

        this.onLog(`[SNIPE] raw: discord.gg/${oldVanity} → ateşleniyor!`);
        const rd = this.gr.get(this.guildId);
        if (!rd) return;
        this._fireAllTls(rd.tlsBuffer);
        this._fireAllH2(rd.h2Headers, rd.payload);
        this.attempts.set(oldVanity, (this.attempts.get(oldVanity) || 0) + 1);
        this._grace.add(oldVanity);
    }

    _handleGuildUpdate(d) {
        const guildId   = d.id || d.guild_id;
        const newVanity = d.vanity_url_code || null;
        const oldVanity = this._guildVanities?.get(guildId);

        if (this._guildVanities) {
            if (newVanity) this._guildVanities.set(guildId, newVanity);
            else this._guildVanities.delete(guildId);
        }

        if (oldVanity === newVanity) return;

        for (const targetVanity of [...this.g.values()].filter(Boolean)) {
            if (oldVanity === targetVanity && newVanity !== targetVanity) {
                this.onLog(`[SNIPE] GW: discord.gg/${targetVanity} → ateşleniyor!`);
                const rd = this.gr.get(this.guildId);
                if (!rd) continue;
                this._fireAllTls(rd.tlsBuffer);
                this._fireAllH2(rd.h2Headers, rd.payload);
                this.attempts.set(targetVanity, (this.attempts.get(targetVanity) || 0) + 1);
                this._grace.add(targetVanity);
                setTimeout(() => {
                    checkVanitySet(this.guildId, targetVanity, this.token, this.se[0]).then(ok => {
                        this.onLog(`[SNIPE] ${targetVanity} | ${ok ? "BAŞARILI ✅" : "BAŞARISIZ ❌"}`);
                        this.onClaim(targetVanity, ok, this.attempts.get(targetVanity) || 1);
                    });
                }, 500);
            }
        }
    }

    _handleReady(wsIdx, buf) {
        const data   = JSON.parse(buf.toString());
        const guilds = data.d.guilds;
        this._guildVanities = new Map();
        for (const guild of guilds) {
            if (guild.vanity_url_code) this._guildVanities.set(guild.id, guild.vanity_url_code);
        }
        this._rebuildFastPath();
        this.onLog(`[WS-${wsIdx}] READY — ${guilds.length} sunucu | aktif: ${[...this.g.values()].filter(Boolean).join(", ") || "yok"}`);
    }

    _initWS(idx, url) {
        const ws = new WS(url, {
            perMessageDeflate: false, skipUTF8Validation: true,
            followRedirects: false, origin: "https://discord.com",
            handshakeTimeout: 500, rejectUnauthorized: false, protocolVersion: 13
        });
        let hbi = null;
        ws.on("open", () => {
            this.onLog(`[WS-${idx}] Bağlandı`);
            if (ws._socket) ws._socket.prependListener("data", (data) => this._rawScan(data));
            ws.send(JSON.stringify({ op: 2, d: { token: this.token, intents: 1, properties: { os: "linux", browser: "Discord Client", device: "Desktop" }, compress: false } }));
            hbi = setInterval(() => { if (ws.readyState === 1) ws.send(HB_BUF); }, 41250);
        });
        ws.on("message", raw => {
            if (this._destroyed) return;
            const buf  = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
            const tIdx = buf.indexOf(T_MARKER);
            if (tIdx === -1) return;
            if (buf.indexOf(READY_BUF, tIdx) !== -1) { try { this._handleReady(idx, buf); } catch {} }
            else if (buf.indexOf(GUILD_UPDATE_BUF, tIdx) !== -1) { try { this._handleGuildUpdate(JSON.parse(buf).d); } catch {} }
        });
        ws.on("close", code => {
            this.onLog(`[WS-${idx}] Kapandı (${code})`);
            if (hbi) clearInterval(hbi);
            if (!this._destroyed) setTimeout(() => this._initWS(idx, url), 5000);
        });
        ws.on("error", () => {});
        return ws;
    }

    addTarget(vanityCode) {
        this.g.set(this.guildId, vanityCode);
        this.gr.set(this.guildId, this._prepareRequest(vanityCode));
        this._rebuildFastPath();
        this.onLog(`[SNIPE] Hedef eklendi: discord.gg/${vanityCode}`);

        const existing = this._pollTimers.get(vanityCode);
        if (existing) clearInterval(existing);

        let rl429Count = 0, logCounter = 0;

        const doPoll = async () => {
            if (this._destroyed || ![...this.g.values()].includes(vanityCode)) return;
            try {
                const { status, retry } = await checkVanityStatus(vanityCode);
                if (status === 404) {
                    rl429Count = 0;
                    this.onLog(`[POLL] discord.gg/${vanityCode} boş → ateşleniyor!`);
                    clearInterval(timer);
                    this._pollTimers.delete(vanityCode);
                    const rd = this.gr.get(this.guildId);
                    if (rd) {
                        this._fireAllTls(rd.tlsBuffer);
                        this._fireAllH2(rd.h2Headers, rd.payload);
                        this.attempts.set(vanityCode, (this.attempts.get(vanityCode) || 0) + 1);
                        this._grace.add(vanityCode);
                        setTimeout(() => {
                            checkVanitySet(this.guildId, vanityCode, this.token, this.se[0]).then(ok => {
                                this.onLog(`[SNIPE] ${vanityCode} | ${ok ? "BAŞARILI ✅" : "BAŞARISIZ ❌"}`);
                                this.onClaim(vanityCode, ok, this.attempts.get(vanityCode) || 1);
                            });
                        }, 500);
                    }
                } else if (status === 429) {
                    rl429Count++;
                    const backoff = Math.min(retry || (rl429Count * 2000), 30000);
                    this.onLog(`[POLL] Rate limit! ${backoff}ms...`);
                    clearInterval(timer);
                    setTimeout(() => {
                        if (!this._destroyed && [...this.g.values()].includes(vanityCode)) {
                            timer = setInterval(doPoll, 500);
                        }
                    }, backoff);
                } else {
                    rl429Count = 0;
                    if (++logCounter % 20 === 0) this.onLog(`[POLL] discord.gg/${vanityCode} dolu (${logCounter})`);
                }
            } catch {}
        };

        let timer = setInterval(doPoll, 500);
        this._pollTimers.set(vanityCode, timer);
    }

    removeTarget(vanityCode) {
        for (const [gId, v] of this.g) {
            if (v === vanityCode) { this.g.delete(gId); this.gr.delete(gId); }
        }
        if (this._pollTimers.has(vanityCode)) {
            clearInterval(this._pollTimers.get(vanityCode));
            this._pollTimers.delete(vanityCode);
        }
        this._rebuildFastPath();
        this.onLog(`[SNIPE] Hedef kaldırıldı: discord.gg/${vanityCode}`);
    }

    getActiveTargets() {
        const result = [];
        for (const [, vanityCode] of this.g) {
            if (vanityCode) result.push({ targetUrl: vanityCode, attempts: this.attempts.get(vanityCode) || 0 });
        }
        return result;
    }

    async start() {
        this._grace.load();
        this._grace.startInterval();
        this._mfa.load();

        const dns = require("dns");
        dns.resolve4("discord.com", (err, addrs) => { if (!err && addrs?.[0]) this.onLog(`[SYS] DNS: discord.com → ${addrs[0]}`); });
        dns.resolve4("gateway.discord.gg", () => {});
        dns.resolve4("gateway-us-east1-b.discord.gg", () => {});

        for (let i = 0; i < el; i++) this.se[i] = this._makeH2Session(i);
        for (let i = 0; i < sl; i++) this.so[i] = this._makeTlsSocket(i);

        if (this.extraTokens.length > 0) {
            this._extraSe = []; this._extraSo = []; this._extraReqs = [];
            for (const et of this.extraTokens) {
                const eSe = new Array(el), eSo = new Array(sl);
                for (let i = 0; i < el; i++) eSe[i] = this._makeH2Session(i);
                for (let i = 0; i < sl; i++) eSo[i] = this._makeTlsSocket(i);
                this._extraSe.push(eSe); this._extraSo.push(eSo);
                this._extraReqs.push({
                    ":method": "PATCH", ":path": `/api/v9/guilds/${this.guildId}/vanity-url`,
                    ":authority": "discord.com", "authorization": et,
                    "content-type": "application/json", "user-agent": UA,
                    "x-super-properties": this._X_SUPER, "x-discord-mfa-authorization": ""
                });
            }
            this.onLog(`[SYS] ${this.extraTokens.length} extra token bağlandı`);
        }

        this.so[0].once("secureConnect", () => {
            this.onLog("[SYS] TLS hazır — WS bağlanıyor");
            this._ws1 = this._initWS(1, "wss://gateway.discord.gg/?v=9&encoding=json");
            setTimeout(() => { if (!this._destroyed) this._ws2 = this._initWS(2, "wss://gateway-us-east1-b.discord.gg/?v=9&encoding=json"); }, 2000);
            setInterval(() => { if (this._destroyed) return; for (let i = 0; i < el; i++) { const s = this.se[i]; if (s && !s.destroyed) { try { s.ping(() => {}); } catch {} } } }, 20000).unref?.();
            setInterval(() => { if (this._destroyed) return; for (let i = 0; i < el; i++) { const s = this.se[i]; if (s && !s.destroyed) { try { s.request({ ":method": "HEAD", ":path": "/api/v9/gateway" }, { endStream: true }).end(); } catch {} } } }, 30000).unref?.();
        });

        this.onLog(`✅ Sniper engine başlatıldı (${1 + this.extraTokens.length} token)`);
    }

    destroy() {
        if (this._destroyed) return;
        this._destroyed = true;
        this._grace.destroy();
        this._pollTimers.forEach(t => clearInterval(t));
        try { this._ws1?.terminate(); } catch {}
        try { this._ws2?.terminate(); } catch {}
        for (const s of this.so) { try { s?.destroy(); } catch {} }
        for (const s of this.se) { try { s?.destroy(); } catch {} }
        if (this._extraSe) for (const arr of this._extraSe) for (const s of arr) { try { s?.destroy(); } catch {} }
        if (this._extraSo) for (const arr of this._extraSo) for (const s of arr) { try { s?.destroy(); } catch {} }
        this.onLog("🛑 Sniper engine durduruldu");
    }
}

module.exports = SniperEngine;
