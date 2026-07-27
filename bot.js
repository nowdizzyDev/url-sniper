'use strict';

const {
    Client,
    GatewayIntentBits,
    Partials
} = require('discord.js');
const fs   = require('fs');
const path = require('path');
const config       = require('./config.json');
const SniperEngine = require('./utils/sniperEngine');
const SniperDB     = require('./utils/database');
const PresenceManager = require('./utils/presence');
const { sendClaimLog } = require('./utils/claimLog');

class SniperBot {
    constructor() {
        this.client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.MessageContent,
                GatewayIntentBits.DirectMessages,
            ],
            partials: [Partials.Channel, Partials.Message]
        });

        this.db = new SniperDB();

        this.presence = new PresenceManager();

        this.claimedUrls = this.db.getClaimedUrls().map(r => ({
            url:       r.url,
            claimedAt: r.claimed_at,
            attempts:  r.attempts
        }));

        this.engine = new SniperEngine({
            token:       config.token,
            extraTokens: config.extraTokens || [],
            guildId:     config.guildId,
            password:    config.password,
            onClaim: (vanityCode, success, attempts) => {
                if (success) {
                    this.db.addClaimedUrl(vanityCode, config.guildId, attempts);
                    this.db.removeActiveSnipe(vanityCode, config.guildId);
                    this.claimedUrls.unshift({ url: vanityCode, claimedAt: Date.now(), attempts });
                    console.log(`✅ ALINDI: discord.gg/${vanityCode} (${attempts} deneme)`);
                    sendClaimLog(this.client, vanityCode);
                }
            },
            onLog: (msg) => console.log(msg)
        });

        this._lastChannel = null;
        this._startTime   = Date.now(); // kaç saattir aktif için

        this.urlSniper = {
            getAllActiveSnipes: () => this.engine.getActiveTargets(),
            sessions: { forEach: () => {} }
        };

        this._loadEvents();
    }

    _loadEvents() {
        const eventsPath = path.join(__dirname, 'events');
        for (const file of fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'))) {
            const event = require(path.join(eventsPath, file));
            if (event.once) {
                this.client.once(event.name, (...args) => event.execute(...args, this));
            } else {
                this.client.on(event.name, (...args) => event.execute(...args, this));
            }
            console.log(`✅ Event yüklendi: ${event.name}`);
        }
    }

    async start() {
        console.log('');
        console.log('  ███████╗███╗   ██╗██╗██████╗ ███████╗██████╗ ');
        console.log('  ██╔════╝████╗  ██║██║██╔══██╗██╔════╝██╔══██╗');
        console.log('  ███████╗██╔██╗ ██║██║██████╔╝█████╗  ██████╔╝');
        console.log('  ╚════██║██║╚██╗██║██║██╔═══╝ ██╔══╝  ██╔══██╗');
        console.log('  ███████║██║ ╚████║██║██║     ███████╗██║  ██║');
        console.log('  ╚══════╝╚═╝  ╚═══╝╚═╝╚═╝     ╚══════╝╚═╝  ╚═╝');
        console.log('');
        console.log('              Vanity URL Sniper v2.0');
        console.log('                  by NowDizzY');
        console.log('');

        this.client.on('error', err => console.error('[Discord Hatası]', err.message));

        this.client.on('clientReady', async () => {
            console.log(`✅ Bot girişi: ${this.client.user.tag}`);
            console.log(`👤 User token: ${config.token?.slice(0, 15)}...`);
            console.log(`🎯 Hedef sunucu: ${config.guildId}`);
            console.log(`📌 Prefix: ${config.prefix || '.'}`);
            console.log(`🔑 MFA şifre: ${config.password ? 'Ayarlanmış ✅' : 'Ayarlanmamış ❌'}`);
            console.log('');

            if (config.password) await this._initMfa();

            await this.engine.start();

            const saved = this.db.getActiveSnipes();
            if (saved.length > 0) {
                console.log(`[DB] ${saved.length} aktif sniper yeniden yükleniyor...`);
                for (const row of saved) {
                    this.engine.addTarget(row.url);
                    console.log(`[DB] ↺ discord.gg/${row.url} yeniden başlatıldı`);
                }
            }

            setTimeout(() => this.presence.start(), 5000);

            console.log('');
            console.log('Komutlar:');
            console.log('  .sniper       → Sniper panelini aç');
            console.log('  .ekle <url>   → URL ekle (örn: .ekle torrent)');
            console.log('  .kaldir <url> → URL kaldır');
            console.log('');
        });

        const tryLogin = () => {
            this.client.login(config.botToken).catch(err => {
                console.error('[Bot Giriş Hatası]', err.message);
                console.log('⏳ 10 saniye sonra tekrar deneniyor...');
                setTimeout(tryLogin, 10000);
            });
        };

        tryLogin();
    }

    async _initMfa() {
        const { execFile } = require('child_process');
        const mfaPath = path.join(__dirname, 'utils/mfa.cjs');
        console.log('[MFA] mfa.cjs başlatılıyor...');
        const child = execFile('node', [mfaPath]);
        child.stdout?.on('data', d => process.stdout.write(d));
        child.stderr?.on('data', d => process.stderr.write(d));
    }

    _getLogChannel() {

        if (config.logChannelId && !config.logChannelId.startsWith('LOG_')) {
            try {
                const ch = this.client.channels.cache.get(config.logChannelId);
                if (ch) return ch;
            } catch {}
        }

        return this._lastChannel;
    }
}

module.exports = SniperBot;

const shutdown = (sig) => {
    console.log(`\n⏹️ ${sig} — kapatılıyor...`);
    try { global._sniperBot?.engine?.destroy(); } catch {}
    try { global._sniperBot?.presence?.destroy(); } catch {}
    try { global._sniperBot?.db?.close(); } catch {}
    setTimeout(() => process.exit(0), 500);
};

process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
