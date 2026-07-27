'use strict';

const Database = require('better-sqlite3');
const path     = require('path');

const DB_PATH = path.join(__dirname, '..', 'sniper.db');

class SniperDB {
    constructor() {
        this.db = new Database(DB_PATH);
        this.db.pragma('journal_mode = WAL');
        this._init();
    }

    _init() {
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS active_snipes (
                id        INTEGER PRIMARY KEY AUTOINCREMENT,
                url       TEXT NOT NULL,
                guild_id  TEXT NOT NULL,
                added_at  INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000),
                UNIQUE(url, guild_id)
            );

            CREATE TABLE IF NOT EXISTS claimed_urls (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                url        TEXT NOT NULL,
                guild_id   TEXT NOT NULL DEFAULT '',
                claimed_at INTEGER NOT NULL,
                attempts   INTEGER NOT NULL DEFAULT 0
            );
        `);
    }

    addActiveSnipe(url, guildId) {
        this.db.prepare(`INSERT OR IGNORE INTO active_snipes (url, guild_id) VALUES (?, ?)`)
            .run(url, guildId);
    }

    removeActiveSnipe(url, guildId) {
        if (guildId) {
            this.db.prepare(`DELETE FROM active_snipes WHERE url = ? AND guild_id = ?`).run(url, guildId);
        } else {
            this.db.prepare(`DELETE FROM active_snipes WHERE url = ?`).run(url);
        }
    }

    getActiveSnipes() {
        return this.db.prepare(`SELECT url, guild_id, added_at FROM active_snipes ORDER BY added_at ASC`).all();
    }

    clearActiveSnipes() {
        this.db.prepare(`DELETE FROM active_snipes`).run();
    }

    addClaimedUrl(url, guildId, attempts) {
        this.db.prepare(`INSERT INTO claimed_urls (url, guild_id, claimed_at, attempts) VALUES (?, ?, ?, ?)`)
            .run(url, guildId, Date.now(), attempts);
    }

    getClaimedUrls() {
        return this.db.prepare(`SELECT url, guild_id, claimed_at, attempts FROM claimed_urls ORDER BY claimed_at DESC`).all();
    }

    close() {
        try { this.db.close(); } catch {}
    }
}

module.exports = SniperDB;
