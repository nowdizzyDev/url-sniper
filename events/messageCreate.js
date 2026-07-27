'use strict';

const fs   = require('fs');
const path = require('path');
const config = require('../config.json');

const commands = new Map();

const commandsPath = path.join(__dirname, '../commands');
for (const file of fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'))) {
    const cmd = require(path.join(commandsPath, file));
    commands.set(cmd.name, cmd);
    console.log(`✅ Komut yüklendi: .${cmd.name}`);
}

module.exports = {
    name: 'messageCreate',
    async execute(message, bot) {
        if (message.author.bot) return;

        if (message.author.id !== config.ownerId) return;

        const prefix = config.prefix || '.';
        if (!message.content.startsWith(prefix)) return;

        const args        = message.content.slice(prefix.length).trim().split(/\s+/);
        const commandName = args[0]?.toLowerCase();
        if (!commandName) return;

        const command = commands.get(commandName);
        if (!command) return;

        console.log(`[KOMUT] .${commandName}`);
        try {
            await command.execute(message, bot, args.slice(1));
        } catch (err) {
            console.error(`[HATA] .${commandName}:`, err);
            try { await message.reply({ content: '❌ Hata: ' + err.message, allowedMentions: { repliedUser: false } }); } catch {}
        }
    }
};
