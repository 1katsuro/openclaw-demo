const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const config = {
    PORT: Number(process.env.PORT) || 3000,
    WS_URL: process.env.WS_URL,
    GATEWAY_TOKEN: (process.env.GATEWAY_TOKEN || '').trim(),
    CONNECT_TIMEOUT_MS: Number(process.env.CONNECT_TIMEOUT_MS) || 8000,
    DEVICE_AUTH_VERSION: process.env.DEVICE_AUTH_VERSION || 'v3',
};

const runtimeConfig = {
    WS_URL: config.WS_URL,
    GATEWAY_TOKEN: config.GATEWAY_TOKEN,
    CONNECT_TIMEOUT_MS: config.CONNECT_TIMEOUT_MS,
    DEVICE_AUTH_VERSION: config.DEVICE_AUTH_VERSION,
};

if (!config.GATEWAY_TOKEN) {
    console.warn('[OpenClaw] GATEWAY_TOKEN is missing. Set it in .env for WebSocket authentication to work.');
}

function serializeConfigForScript(cfg) {
    return JSON.stringify(cfg).replace(/</g, '\\u003c');
}

// Serve static files (HTML, CSS, JS, assets)
app.use(express.static(path.join(__dirname)));

app.get('/openclaw-config.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`window.__OPENCLAW_ENV__ = ${serializeConfigForScript(runtimeConfig)};`);
});

app.listen(config.PORT, () => {
    console.log(`OpenClaw demo server running at http://localhost:${config.PORT}`);
});
