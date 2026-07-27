'use strict';

const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
} = require('discord.js');

const config = require('../config.json');
const e      = require('../emoji.json');

function buildContainer(vanityCode) {
    const container = new ContainerBuilder()
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `## ${e.log} Vanity URL Alındı\n\n` +
                `${e.check} **discord.gg/${vanityCode}** başarıyla claim edildi!`
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small)
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.info} **Detaylar**\n` +
                `> ${e.star} URL: \`discord.gg/${vanityCode}\`\n` +
                `> ${e.star} Sunucu: \`${config.guildId}\`\n` +
                `> ${e.star} Zaman: <t:${Math.floor(Date.now() / 1000)}:F>`
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small)
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `${e.time} <t:${Math.floor(Date.now() / 1000)}:R> alındı.\n-# NowDizzY`
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large)
        );

    if (config.bannerUrl) {
        container.addMediaGalleryComponents(
            new MediaGalleryBuilder().addItems(
                new MediaGalleryItemBuilder().setURL(config.bannerUrl)
            )
        );
    }

    return container;
}

async function sendClaimLog(client, vanityCode) {
    if (!client) return;

    const payload = {
        flags: MessageFlags.IsComponentsV2,
        components: [buildContainer(vanityCode)]
    };

    if (config.logChannelId && !config.logChannelId.startsWith('LOG_')) {
        try {
            const ch = await client.channels.fetch(config.logChannelId);
            if (ch) await ch.send(payload);
        } catch (err) {
            console.error('[claimLog] Log kanalı hatası:', err.message);
        }
    }

    if (config.ownerId) {
        try {
            const owner = await client.users.fetch(config.ownerId);
            await owner.send(payload);
        } catch (err) {
            console.error('[claimLog] DM hatası:', err.message);
        }
    }
}

module.exports = { sendClaimLog };
