'use strict';

const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
} = require('discord.js');

const fs     = require('fs');
const path   = require('path');
const config = require('../config.json');
const e      = require('../emoji.json');

module.exports = {
    name: 'durum',
    description: 'Engine ve sistem durumunu gösterir',
    async execute(message, bot) {
        const engine = bot.engine;

        const ws1 = engine?._ws1?.readyState;
        const ws2 = engine?._ws2?.readyState;
        const wsState = (s) => s === 1 ? `${e.check} Bağlı` : `${e.cross} Kopuk`;

        const mfaPath  = path.join(__dirname, '../mfa.txt');
        let mfaStatus  = `${e.cross} Yok`;
        try {
            const mfaTxt = fs.readFileSync(mfaPath, 'utf8').trim();
            if (mfaTxt) {

                const parts = mfaTxt.split('.');
                if (parts.length === 3) {
                    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
                    const exp     = payload.exp * 1000;
                    const left    = Math.max(0, Math.floor((exp - Date.now()) / 1000));
                    mfaStatus = left > 0
                        ? `${e.check} Geçerli — ${left}sn kaldı`
                        : `${e.warning} Süresi dolmuş`;
                } else {
                    mfaStatus = `${e.check} Mevcut`;
                }
            }
        } catch {}

        const h2Active = (engine?.se || []).filter(s => s && !s.destroyed).length;
        const tlsActive = (engine?.so || []).filter(s => s && !s.destroyed).length;

        const uptimeMs  = Date.now() - (bot._startTime || Date.now());
        const uptimeH   = Math.floor(uptimeMs / 3600000);
        const uptimeM   = Math.floor((uptimeMs % 3600000) / 60000);
        const uptimeS   = Math.floor((uptimeMs % 60000) / 1000);
        const uptimeStr = uptimeH > 0 ? `${uptimeH}s ${uptimeM}dk` : uptimeM > 0 ? `${uptimeM}dk ${uptimeS}sn` : `${uptimeS}sn`;

        const wsPing = bot.client.ws.ping;

        const extraCount = (config.extraTokens || []).filter(t => !t.startsWith('EKSTRA')).length;

        const container = new ContainerBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `## ${e.log} Sistem Durumu`
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${e.info} **Bağlantılar**\n` +
                    `> ${e.star} WS-1: ${wsState(ws1)}\n` +
                    `> ${e.star} WS-2: ${wsState(ws2)}\n` +
                    `> ${e.star} H2 Session: \`${h2Active}/${engine?.se?.length || 0}\` aktif\n` +
                    `> ${e.star} TLS Socket: \`${tlsActive}/${engine?.so?.length || 0}\` aktif\n` +
                    `> ${e.star} WS Ping: \`${wsPing}ms\``
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${e.info} **MFA & Token**\n` +
                    `> ${e.star} MFA: ${mfaStatus}\n` +
                    `> ${e.star} Extra Token: \`${extraCount}\` adet`
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${e.info} **Genel**\n` +
                    `> ${e.star} Uptime: \`${uptimeStr}\`\n` +
                    `> ${e.star} Aktif Snipe: \`${engine?.getActiveTargets?.()?.length || 0}\`\n` +
                    `> ${e.star} Alınan URL: \`${bot.claimedUrls?.length || 0}\``
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `-# NowDizzY · <t:${Math.floor(Date.now() / 1000)}:R>`
                )
            );

        await message.reply({
            flags: MessageFlags.IsComponentsV2,
            components: [container],
            allowedMentions: { repliedUser: false }
        });
    }
};
