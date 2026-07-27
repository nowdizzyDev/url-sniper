'use strict';

module.exports = {
    name: 'ms',
    description: 'Bot ve API gecikmesini gösterir',
    async execute(message, bot) {
        const t1  = Date.now();
        const msg = await message.reply({ content: '📡 Ölçülüyor...', allowedMentions: { repliedUser: false } });
        const ws  = bot.client.ws.ping;
        const api = Date.now() - t1;

        await msg.edit(
            `📡 **Gecikme**\n` +
            `> WebSocket: \`${ws}ms\`\n` +
            `> API Round-trip: \`${api}ms\``
        );
    }
};
