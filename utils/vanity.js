"use strict";

const https = require("https");

function checkVanityStatus(vanityCode) {
    return new Promise(res => {
        const req = https.get(
            `https://discord.com/api/v9/invites/${vanityCode}`,
            { rejectUnauthorized: false },
            (r) => {
                const retry = parseInt(r.headers["retry-after"] || "0", 10) * 1000;
                r.resume();
                res({ status: r.statusCode, retry });
            }
        );
        req.on("error", () => res({ status: 0, retry: 0 }));
        req.setTimeout(3000, () => { req.destroy(); res({ status: 0, retry: 0 }); });
    });
}

function checkVanitySet(guildId, vanityCode, token, h2Session) {
    if (!h2Session || h2Session.destroyed) return Promise.resolve(false);
    return new Promise(res => {
        try {
            const stream = h2Session.request({
                ":method": "GET",
                ":path": `/api/v9/guilds/${guildId}/vanity-url`,
                "authorization": token
            });
            let data = "";
            stream.on("data",  c => { data += c; });
            stream.on("end",   () => { try { res(JSON.parse(data).code === vanityCode); } catch { res(false); } });
            stream.on("error", () => res(false));
            stream.end();
        } catch { res(false); }
    });
}

module.exports = { checkVanityStatus, checkVanitySet };
