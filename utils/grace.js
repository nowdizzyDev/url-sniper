"use strict";

const fs   = require("fs");
const path = require("path");

const GRACE_MS            = 30 * 24 * 60 * 60 * 1000;
const GRACE_EARLY_MS      = 50;
const GRACE_PREDICTIVE_MS = 10;
const GRACE_FILE          = path.join(__dirname, "..", "grace.txt");

class GraceManager {
    constructor(onFire) {
        this.grace       = new Map();
        this.graceTimers = new Map();
        this.gracesFired = new Set();
        this.loaded      = false;
        this.onFire      = onFire || (() => {});
        this._interval   = null;
    }

    load() {
        try {
            const data = fs.readFileSync(GRACE_FILE, "utf8");
            for (const line of data.split("\n").map(l => l.trim()).filter(Boolean)) {
                const [code, tsStr] = line.split(",");
                if (!code || !tsStr) continue;
                let exp = parseInt(tsStr, 10);
                if (!Number.isFinite(exp)) continue;
                if (exp < 10_000_000_000) exp *= 1000;
                this.grace.set(code, exp);
            }
        } catch {}
        this.loaded = true;
    }

    save() {
        if (!this.loaded) return;
        try {
            let out = "";
            this.grace.forEach((exp, c) => { out += `${c},${exp}\n`; });
            fs.writeFileSync(GRACE_FILE + ".tmp", out);
            fs.renameSync(GRACE_FILE + ".tmp", GRACE_FILE);
        } catch {}
    }

    add(code) {
        this.grace.set(code, Date.now() + GRACE_MS);
        this.save();
    }

    has(code) {
        return this.grace.has(code);
    }

    _fire(code) {
        if (!this.grace.has(code)) { this.graceTimers.delete(code); return; }
        this.graceTimers.delete(code);
        this.gracesFired.add(code);
        this.onFire(code);
    }

    _schedule(code, fireAt) {
        const delay = fireAt - Date.now();
        if (delay <= 0) { this._fire(code); return; }
        const t = setTimeout(() => this._fire(code), delay);
        this.graceTimers.set(code, t);
    }

    startInterval() {
        this._interval = setInterval(() => {
            const now = Date.now();
            for (const [code, exp] of this.grace) {
                const fireAt = exp - GRACE_EARLY_MS - GRACE_PREDICTIVE_MS;
                if (now < fireAt - 1000) continue;
                if (this.graceTimers.has(code)) continue;
                if (this.gracesFired.has(code)) continue;
                this._schedule(code, fireAt);
            }
        }, 100);
        this._interval.unref?.();
    }

    destroy() {
        if (this._interval) clearInterval(this._interval);
        this.graceTimers.forEach(t => clearTimeout(t));
    }
}

module.exports = GraceManager;
