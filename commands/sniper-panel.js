'use strict';

const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
} = require('discord.js');

const config = require('../config.json');
const e      = require('../emoji.json');

module.exports = {
    name: 'sniper',
    description: 'Bot Sniper Panelini gösterir',
    async execute(message, bot) {
        try {
            await sendSniperPanel(message, bot);
        } catch (err) {
            console.error('[sniper-panel]', err);
            try { await message.reply({ content: '❌ Hata: ' + err.message, allowedMentions: { repliedUser: false } }); } catch {}
        }
    }
};

async function sendSniperPanel(context, bot, edit = false) {
    const activeSnipes = bot.engine?.getActiveTargets() || [];
    const claimedUrls  = bot.claimedUrls || [];

    const uptimeMs  = Date.now() - (bot._startTime || Date.now());
    const uptimeH   = Math.floor(uptimeMs / 3600000);
    const uptimeM   = Math.floor((uptimeMs % 3600000) / 60000);
    const uptimeS   = Math.floor((uptimeMs % 60000) / 1000);
    const uptimeStr = uptimeH > 0 ? `${uptimeH}s ${uptimeM}dk` : uptimeM > 0 ? `${uptimeM}dk ${uptimeS}sn` : `${uptimeS}sn`;

    let guildName = config.guildId;
    try {
        const g = context.client.guilds.cache.get(config.guildId);
        if (g) guildName = g.name;
    } catch {}

    const trackingText = activeSnipes.length === 0
        ? `> -# Henüz takip edilen URL yok`
        : activeSnipes.map((s, i) =>
            `> ${e.star} \`discord.gg/${s.targetUrl}\` — ${s.attempts} atış`
          ).join('\n');

    const claimedText = claimedUrls.length === 0
        ? `> -# Henüz elde edilen URL yok`
        : claimedUrls.slice(0, 5).map((c, i) =>
            `> ${e.check} \`discord.gg/${c.url}\` — <t:${Math.floor(c.claimedAt / 1000)}:R>`
          ).join('\n');

    const sep      = new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large);
    const sepSmall = new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small);

    const container = new ContainerBuilder()
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `## ${e.log} Bot Sniper Paneli\n\n` +
                `${e.info} Hoş geldin! Sniper sistemi aktif durumda.`
            )
        )
        .addSeparatorComponents(sepSmall)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.info} **Genel Bilgi**\n` +
                `> ${e.star} Hedef Sunucu: \`${guildName}\`\n` +
                `> ${e.star} Uptime: \`${uptimeStr}\`\n` +
                `> ${e.star} Aktif URL: \`${activeSnipes.length}\`\n` +
                `> ${e.star} Alınan URL: \`${claimedUrls.length}\``
            )
        )
        .addSeparatorComponents(sep)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.log} **Takip Edilen URL'ler** (${activeSnipes.length})\n` +
                trackingText
            )
        )
        .addSeparatorComponents(sepSmall)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.check} **Elde Edilen URL'ler** (${claimedUrls.length})\n` +
                claimedText
            )
        )
        .addSeparatorComponents(sepSmall)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.time} <t:${Math.floor(Date.now() / 1000)}:R> güncellendi.\n-# NowDizzY`
            )
        );

    const payload = {
        flags: MessageFlags.IsComponentsV2,
        components: [container]
    };

    if (edit) return context.editReply(payload);
    return context.reply({ ...payload, allowedMentions: { repliedUser: false } });
}

module.exports.sendSniperPanel = sendSniperPanel;
