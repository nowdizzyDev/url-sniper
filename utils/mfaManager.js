"use strict";

const fs   = require("fs");
const path = require("path");

const MFA_FILE = path.join(__dirname, "..", "mfa.txt");

class MfaManager {
    constructor(onTokenUpdate) {
        this.token         = null;
        this.onTokenUpdate = onTokenUpdate || (() => {});
    }

    load() {
        if (!fs.existsSync(MFA_FILE)) fs.writeFileSync(MFA_FILE, "", "utf8");
        this._read();
        fs.watch(MFA_FILE, { persistent: false }, (event) => {
            if (event === "change" || event === "rename") setTimeout(() => this._read(), 50);
        });
    }

    _read() {
        try {
            const t = fs.readFileSync(MFA_FILE, "utf8").trim();
            if (t && t !== this.token) {
                this.token = t;
                this.onTokenUpdate(t);
            }
        } catch {}
    }

    get() {
        return this.token || "";
    }
}

module.exports = MfaManager;
