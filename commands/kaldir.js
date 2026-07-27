'use strict';

const config = require('../config.json');

module.exports = {
    name: 'kaldir',
    description: 'Vanity URL sniper kaldır',
    async execute(message, bot, args) {
        const targetUrl = args[0]?.trim().toLowerCase().replace('discord.gg/', '');

        if (!targetUrl) {
            return message.reply({ content: '❌ Kullanım: `.kaldir <vanity_url>`', allowedMentions: { repliedUser: false } });
        }

        bot.engine.removeTarget(targetUrl);
        bot.db.removeActiveSnipe(targetUrl, config.guildId);

        await message.reply({
            content: `🛑 \`discord.gg/${targetUrl}\` takipten kaldırıldı.`,
            allowedMentions: { repliedUser: false }
        });
    }
};
