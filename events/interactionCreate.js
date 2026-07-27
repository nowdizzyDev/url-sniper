'use strict';

const config = require('../config.json');

module.exports = {
    name: 'interactionCreate',
    async execute(interaction, bot) {
        try {

            if (interaction.isModalSubmit()) {

                if (interaction.customId === 'sniper_add_modal') {
                    const targetUrl = interaction.fields
                        .getTextInputValue('sniper_url_input')
                        .trim().toLowerCase()
                        .replace('discord.gg/', '');

                    if (!targetUrl) {
                        return interaction.reply({ content: '❌ Geçerli bir URL girin!', ephemeral: true });
                    }

                    const active = bot.urlSniper?.getAllActiveSnipes?.() || [];
                    if (active.find(s => s.targetUrl === targetUrl)) {
                        return interaction.reply({
                            content: `⚠️ \`discord.gg/${targetUrl}\` zaten takip ediliyor!`,
                            ephemeral: true
                        });
                    }

                    await interaction.deferReply({ ephemeral: true });

                    try {
                        const snipeId = await bot.urlSniper.startSnipe(
                            interaction.user.id,
                            config.token,
                            targetUrl,
                            config.guildId,
                            (result) => {
                                if (result.success) {
                                    if (!bot.claimedUrls) bot.claimedUrls = [];
                                    bot.claimedUrls.push({
                                        url: targetUrl,
                                        claimedAt: Date.now(),
                                        attempts: result.attempts
                                    });
                                    console.log(`✅ BAŞARILI: discord.gg/${targetUrl} alındı! (${result.attempts} deneme)`);
                                    try {
                                        interaction.channel?.send(
                                            `✅ **Vanity alındı!** \`discord.gg/${targetUrl}\` — ${result.attempts} denemede başarılı!`
                                        ).catch(() => {});
                                    } catch {}
                                } else {
                                    console.log(`❌ BAŞARISIZ: discord.gg/${targetUrl} — ${result.error}`);
                                }
                            },
                            config.password || null
                        );

                        await interaction.editReply({
                            content:
                                `✅ **Sniper başlatıldı!**\n` +
                                `🎯 \`discord.gg/${targetUrl}\`\n` +
                                `🏠 Sunucu: \`${config.guildId}\`\n` +
                                `🔑 MFA: \`${config.password ? 'Aktif ✅' : 'Pasif ❌'}\``
                        });

                    } catch (err) {
                        await interaction.editReply({ content: `❌ Sniper başlatılamadı: ${err.message}` });
                    }
                }

                if (interaction.customId === 'sniper_stop_modal') {
                    const targetUrl = interaction.fields
                        .getTextInputValue('sniper_stop_input')
                        .trim().toLowerCase()
                        .replace('discord.gg/', '');

                    let stoppedAny = false;
                    if (bot.urlSniper?.sessions) {
                        for (const [id, s] of bot.urlSniper.sessions) {
                            if (s.targetUrl === targetUrl) {
                                s.destroy();
                                bot.urlSniper.sessions.delete(id);
                                stoppedAny = true;
                            }
                        }
                    }

                    await interaction.reply({
                        content: stoppedAny
                            ? `🛑 \`discord.gg/${targetUrl}\` için sniper durduruldu.`
                            : `❌ \`discord.gg/${targetUrl}\` için aktif sniper bulunamadı.`,
                        ephemeral: true
                    });
                }
            }

        } catch (err) {
            console.error('[interactionCreate]', err);
            try {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: '❌ Hata: ' + err.message, ephemeral: true });
                }
            } catch {}
        }
    }
};
