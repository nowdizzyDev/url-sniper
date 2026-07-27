"use strict";
const http2 = require("http2");
const tls = require("tls");
const fs = require("fs");
const path = require("path");

const _cfg = require("../config.json");
const config = {
  discordToken: _cfg.token,
  password: _cfg.password
};

const TLS_CFG = {
  minVersion: "TLSv1.3", maxVersion: "TLSv1.3",
  honorCipherOrder: true, rejectUnauthorized: false,
  ecdhCurve: "X25519:P-256:P-384"
};

function makeSession() {
  const s = tls.connect({
    host: "discord.com", port: 443,
    servername: "discord.com",
    ALPNProtocols: ["h2"],
    ...TLS_CFG
  });
  s.setNoDelay(true);
  s.setKeepAlive(true, 5000);
  return s;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Discord/1.0.816 Chrome/138.0.7204.251 Electron/37.6.0 Safari/537.36";
const XSP = Buffer.from(JSON.stringify({
  os: "Windows", browser: "Discord Client", release_channel: "stable",
  client_version: "1.0.816", os_version: "10.0.19045",
  os_arch: "x64", app_arch: "x64", system_locale: "tr",
  has_client_mods: false, client_build_number: 492532,
  native_build_number: 74661, client_event_source: null,
  client_app_state: "focused"
})).toString("base64");

function h2Request(method, path_, body, extraHeaders) {
  return new Promise((resolve, reject) => {
    const session = http2.connect("https://discord.com", {
      createConnection: makeSession,
      settings: { enablePush: false, headerTableSize: 65536, initialWindowSize: 6291456 }
    });
    session.on("error", () => {});
    const headers = {
      ":method": method,
      ":path": path_,
      ":authority": "discord.com",
      "content-type": "application/json",
      "user-agent": UA,
      "x-super-properties": XSP,
      authorization: config.discordToken,
      accept: "*/*"
    };
    if (extraHeaders) Object.assign(headers, extraHeaders);
    const req = session.request(headers);
    let data = "";
    req.on("data", c => data += c);
    req.on("end", () => { session.close(); resolve(data); });
    req.on("error", e => { session.close(); reject(e); });
    if (body) req.end(JSON.stringify(body));
    else req.end();
  });
}

function saveMfaToken(token) {
  fs.writeFileSync(path.join(__dirname, "..", "mfa.txt"), token, "utf8");
  console.log("[MFA] Token kaydedildi:", token.slice(0, 10) + "...");
}

async function getMfaToken() {
  console.log("[MFA] Challenge isteniyor...");
  const r1 = await h2Request("PATCH", "/api/v9/guilds/0/vanity-url", null);
  const d1 = JSON.parse(r1);
  if (d1.code === 60003 && d1.mfa && d1.mfa.ticket) {
    console.log("[MFA] Ticket alındı, şifre gönderiliyor...");
    const r2 = await h2Request("POST", "/api/v9/mfa/finish",
      { ticket: d1.mfa.ticket, mfa_type: "password", data: config.password });
    const d2 = JSON.parse(r2);
    if (d2.token) {
      saveMfaToken(d2.token);
      return true;
    } else {
      console.log("[MFA] Token alınamadı:", JSON.stringify(d2));
      return false;
    }
  } else {
    console.log("[MFA] Beklenmeyen yanıt:", JSON.stringify(d1));
    return false;
  }
}

async function main() {
  const ok = await getMfaToken();
  if (!ok) {
    console.log("[MFA] Başarısız, 5s sonra tekrar...");
    setTimeout(main, 5000);
    return;
  }
  setInterval(async () => {
    console.log("[MFA] Token yenileniyor...");
    await getMfaToken();
  }, 4 * 60 * 1000);
}

main().catch(e => console.error("[MFA] Hata:", e));
