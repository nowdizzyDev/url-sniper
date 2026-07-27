'use strict';

const SniperBot = require('./bot');

const bot = new SniperBot();
global._sniperBot = bot;
bot.start();
