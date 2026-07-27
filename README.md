# Sniper — Vanity URL Sniper

```
  ███████╗███╗   ██╗██╗██████╗ ███████╗██████╗
  ██╔════╝████╗  ██║██║██╔══██╗██╔════╝██╔══██╗
  ███████╗██╔██╗ ██║██║██████╔╝█████╗  ██████╔╝
  ╚════██║██║╚██╗██║██║██╔═══╝ ██╔══╝  ██╔══██╗
  ███████║██║ ╚████║██║██║     ███████╗██║  ██║
  ╚══════╝╚═╝  ╚═══╝╚═╝╚═╝     ╚══════╝╚═╝  ╚═╝

          Vanity URL Sniper v2.0 — by NowDizzY
```

Discord vanity URL sniper. Bot token ile Discord botu olarak çalışır, user token ile vanity URL'leri çeker.

---

## Kurulum

```bash
npm install
```

---

## Yapılandırma

`config.json` dosyasını düzenle:

| Alan | Açıklama |
|------|----------|
| `token` | User token (vanity URL çekmek için) |
| `botToken` | Bot token (komutlar için) |
| `password` | Hesap şifresi (MFA için) |
| `guildId` | Vanity ayarlanacak sunucu ID |
| `prefix` | Komut prefix'i (varsayılan: `.`) |
| `webhook` | Discord webhook URL (bildirim için) |
| `bannerUrl` | DM bildiriminde gösterilecek resim URL |
| `ownerId` | Komut kullanabilecek kullanıcı ID |
| `logChannelId` | Claim bildiriminin gönderileceği kanal ID |
| `extraTokens` | Ek user token'lar (çoklu PATCH için) |

`emoji.json` dosyasından emoji ID'lerini özelleştirebilirsin.

---

## Başlatma

```bash
node .
```

---

## Komutlar

| Komut | Açıklama |
|-------|----------|
| `.sniper` | Sniper panelini göster |
| `.ekle <url>` | Vanity URL takibine ekle |
| `.kaldir <url>` | Vanity URL takibinden çıkar |
| `.liste` | Takip edilen ve alınan URL'leri listele |
| `.durum` | Sistem durumunu göster (WS, MFA, uptime) |
| `.ms` | Bot gecikmesini göster |
| `.test` | Claim log mesajını test et |

---

## Nasıl Çalışır

1. **Gateway (WS)** — Bot iki WebSocket bağlantısı açar. Takip ettiği vanity URL başka bir sunucudan bırakılınca `GUILD_UPDATE` eventi alır ve anında PATCH isteği atar.

2. **Poll** — Aynı zamanda her 500ms'de bir `discord.com/api/v9/invites/<url>` endpoint'ini kontrol eder. 404 dönerse URL boştur, hemen ateşler.

3. **MFA** — `mfa.cjs` ayrı bir process olarak çalışır. Her 4 dakikada bir MFA token'ı yeniler ve `mfa.txt`'e yazar. Engine bu dosyayı izleyerek PATCH isteklerine MFA header'ı ekler.

4. **Grace** — Başarılı snipe sonrası URL 30 gün boyunca `grace.txt`'e kaydedilir. Aynı URL tekrar bırakılırsa grace süresi dolmadan önce otomatik ateşlenir.

5. **Multi-token** — `extraTokens` ile birden fazla user token eklenebilir. URL boşken tüm tokenlar aynı anda PATCH atar.

---

## Klasör Yapısı

```
sniper/
├── config.json          — Yapılandırma
├── emoji.json           — Emoji ID'leri
├── mfa.txt              — MFA token (otomatik)
├── grace.txt            — Grace kayıtları (otomatik)
├── sniper.db            — SQLite veritabanı (otomatik)
├── mfa.cjs              — MFA token yöneticisi
├── bot.js               — Bot sınıfı
├── index.js             — Giriş noktası
├── commands/
│   ├── sniper-panel.js  — .sniper
│   ├── ekle.js          — .ekle
│   ├── kaldir.js        — .kaldir
│   ├── liste.js         — .liste
│   ├── durum.js         — .durum
│   ├── ms.js            — .ms
│   └── test.js          — .test
├── events/
│   ├── messageCreate.js
│   └── interactionCreate.js
└── utils/
    ├── sniperEngine.js  — Ana sniper motoru
    ├── database.js      — SQLite yönetimi
    ├── presence.js      — Rich Presence
    └── claimLog.js      — Claim bildirimleri
```

---

## Notlar

- Komutlar yalnızca `config.json`'daki `ownerId` tarafından kullanılabilir.
- En iyi performans için Avrupa (Frankfurt/Amsterdam) bölgesinde bir VDS kullan.
- Türkiye'den çalıştırıldığında Discord API latency ~400ms civarındadır.
