'use strict';

const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
} = require('discord.js');

const e = require('../emoji.json');

module.exports = {
    name: 'liste',
    description: 'Alınan URL listesini gösterir',
    async execute(message, bot) {
        const claimedUrls  = bot.claimedUrls || [];
        const activeSnipes = bot.engine?.getActiveTargets() || [];

        const claimedText = claimedUrls.length === 0
            ? `> -# Henüz alınan URL yok`
            : claimedUrls.map((c, i) =>
                `> ${e.check} \`discord.gg/${c.url}\` — <t:${Math.floor(c.claimedAt / 1000)}:R>`
              ).join('\n');

        const activeText = activeSnipes.length === 0
            ? `> -# Takip edilen URL yok`
            : activeSnipes.map((s, i) =>
                `> ${e.star} \`discord.gg/${s.targetUrl}\` — ${s.attempts} atış`
              ).join('\n');

        const container = new ContainerBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `## ${e.log} URL Listesi`
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${e.check} **Alınan URL'ler** (${claimedUrls.length})\n${claimedText}`
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${e.star} **Takip Edilen URL'ler** (${activeSnipes.length})\n${activeText}`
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
