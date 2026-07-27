'use strict';

const config = require('../config.json');

module.exports = {
    name: 'ekle',
    description: 'Vanity URL sniper ekle',
    async execute(message, bot, args) {
        const targetUrl = args[0]?.trim().toLowerCase().replace('discord.gg/', '');

        if (!targetUrl) {
            return message.reply({ content: '❌ Kullanım: `.ekle <vanity_url>`\nÖrnek: `.ekle torrent`', allowedMentions: { repliedUser: false } });
        }

        const active = bot.engine.getActiveTargets();
        if (active.find(s => s.targetUrl === targetUrl)) {
            return message.reply({ content: `⚠️ \`discord.gg/${targetUrl}\` zaten takip ediliyor!`, allowedMentions: { repliedUser: false } });
        }

        bot._lastChannel = message.channel;
        bot.engine.addTarget(targetUrl);
        bot.db.addActiveSnipe(targetUrl, config.guildId);

        await message.reply({
            content:
                `✅ **Sniper eklendi!**\n` +
                `🎯 Hedef: \`discord.gg/${targetUrl}\`\n` +
                `🏠 Sunucu: \`${config.guildId}\`\n` +
                `🔑 MFA: \`${config.password ? 'Aktif ✅' : 'Pasif ❌'}\`\n` +
                `-# Restart sonrası otomatik devam eder`,
            allowedMentions: { repliedUser: false }
        });
    }
};
