'use strict';

const { sendClaimLog } = require('../utils/claimLog');

module.exports = {
    name: 'test',
    description: 'Claim log mesajını test et',
    async execute(message, bot) {
        await sendClaimLog(bot.client, 'nowdizzy');
        await message.reply({ content: '✅ Test gönderildi', allowedMentions: { repliedUser: false } });
    }
};
