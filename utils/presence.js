'use strict';

const WS = require('ws');
const config = require('../config.json');

class PresenceManager {
    constructor() {
        this._ws       = null;
        this._hbi      = null;
        this._destroyed = false;
        this._seq      = null;
    }

    start() {
        this._connect();
    }

    _connect() {
        const ws = new WS('wss://gateway.discord.gg/?v=9&encoding=json', {
            perMessageDeflate: false,
            skipUTF8Validation: true,
            rejectUnauthorized: false,
            handshakeTimeout: 5000
        });

        this._ws = ws;

        ws.on('open', () => {
            console.log('[PRESENCE] WebSocket bağlandı');
        });

        ws.on('message', raw => {
            if (this._destroyed) return;
            let data;
            try { data = JSON.parse(raw); } catch { return; }

            const { op, d, s } = data;
            if (s) this._seq = s;

            if (op === 10) {
                const interval = d.heartbeat_interval;
                this._hbi = setInterval(() => {
                    if (ws.readyState === 1) ws.send(JSON.stringify({ op: 1, d: this._seq }));
                }, interval);

                setTimeout(() => {
                    if (ws.readyState === 1) ws.send(JSON.stringify({ op: 1, d: null }));
                }, interval * Math.random());

                ws.send(JSON.stringify({
                    op: 2,
                    d: {
                        token: config.token,
                        capabilities: 30717,
                        intents: 0,
                        properties: {
                            os: 'Windows',
                            browser: 'Discord Client',
                            device: '',
                            system_locale: 'tr',
                            browser_user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9163 Chrome/120.0.6099.291 Electron/28.2.10 Safari/537.36',
                            browser_version: '28.2.10',
                            os_version: '10.0.19045',
                            client_build_number: 492532,
                            native_build_number: 74661,
                            client_event_source: null
                        },
                        presence: {
                            status: 'online',
                            since: null,
                            afk: false,
                            activities: [{
                                name: 'Watching Breaking Bad',
                                type: 0,
                                application_id: '1405129107397673072',
                                details: 'Yo Mr.White',
                                assets: {
                                    large_image: '1405129278387130568',
                                    large_text: '<3'
                                },
                                buttons: ['Mr.White', 'GitHub'],
                                metadata: {
                                    button_urls: [
                                        'https://nowdizzy.dev.tc',
                                        'https://github.com/nowdizzyDev'
                                    ]
                                }
                            }]
                        }
                    }
                }));
            }

            if (op === 0 && data.t === 'READY') {
                console.log(`[PRESENCE] ✅ Ready: ${data.d.user.username}`);

                setInterval(() => {
                    if (this._destroyed || ws.readyState !== 1) return;
                    ws.send(JSON.stringify({
                        op: 3,
                        d: {
                            status: 'online',
                            since: null,
                            afk: false,
                            activities: [{
                                name: 'Watching Breaking Bad',
                                type: 0,
                                application_id: '1405129107397673072',
                                details: 'Yo Mr.White',
                                assets: {
                                    large_image: '1405129278387130568',
                                    large_text: '<3'
                                },
                                buttons: ['Mr.White', 'GitHub'],
                                metadata: {
                                    button_urls: [
                                        'https://nowdizzy.dev.tc',
                                        'https://github.com/nowdizzyDev'
                                    ]
                                }
                            }]
                        }
                    }));
                }, 30000); // Her 30sn'de bir yenile
            }

            if (op === 9) {
                console.log('[PRESENCE] Invalid session, yeniden bağlanıyor...');
                if (this._hbi) clearInterval(this._hbi);
                setTimeout(() => this._connect(), 2000);
            }
        });

        ws.on('close', code => {
            console.log(`[PRESENCE] Kapandı (${code})`);
            if (this._hbi) { clearInterval(this._hbi); this._hbi = null; }
            if (!this._destroyed) {
                setTimeout(() => this._connect(), 5000);
            }
        });

        ws.on('error', e => {
            console.log(`[PRESENCE] Hata: ${e.message}`);
        });
    }

    destroy() {
        this._destroyed = true;
        if (this._hbi) clearInterval(this._hbi);
        try { this._ws?.terminate(); } catch {}
    }
}

module.exports = PresenceManager;
