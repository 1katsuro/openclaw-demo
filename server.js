const express = require('express');
const http = require('http');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = 3000;
const GATEWAY_HOST = '127.0.0.1';
const GATEWAY_PORT = 18789;
const FALLBACK_RUNTIME_CONFIG = {
    WS_URL: 'ws://127.0.0.1:18789',
    GATEWAY_TOKEN: '',
    CONNECT_TIMEOUT_MS: 8000,
    DEVICE_AUTH_VERSION: 'v3',
};

const parsedConnectTimeout = Number.parseInt(process.env.CONNECT_TIMEOUT_MS || '', 10);
const runtimeConfig = {
    WS_URL: process.env.WS_URL || FALLBACK_RUNTIME_CONFIG.WS_URL,
    GATEWAY_TOKEN: (process.env.GATEWAY_TOKEN || FALLBACK_RUNTIME_CONFIG.GATEWAY_TOKEN).trim(),
    CONNECT_TIMEOUT_MS: Number.isFinite(parsedConnectTimeout) && parsedConnectTimeout > 0
        ? parsedConnectTimeout
        : FALLBACK_RUNTIME_CONFIG.CONNECT_TIMEOUT_MS,
    DEVICE_AUTH_VERSION: process.env.DEVICE_AUTH_VERSION || FALLBACK_RUNTIME_CONFIG.DEVICE_AUTH_VERSION,
};

if (!runtimeConfig.GATEWAY_TOKEN) {
    console.warn('[OpenClaw] GATEWAY_TOKEN is missing. Set it in .env for WebSocket authentication to work.');
}

function serializeConfigForScript(config) {
    return JSON.stringify(config).replace(/</g, '\\u003c');
}

// Serve static files (HTML, CSS, JS, assets)
app.use(express.static(path.join(__dirname)));

// Parse JSON bodies
app.use(express.json());

app.get('/openclaw-config.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`window.__OPENCLAW_ENV__ = ${serializeConfigForScript(runtimeConfig)};`);
});

// Proxy endpoint: forward requests to OpenClaw gateway
app.post('/api/chat/completions', (req, res) => {
    const postData = JSON.stringify(req.body);

    const options = {
        hostname: GATEWAY_HOST,
        port: GATEWAY_PORT,
        path: '/chat/completions',
        method: 'POST',
        timeout: 30000,
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData, 'utf8'),
        },
    };

    // Forward relevant headers from the original request
    if (req.headers['x-openclaw-session']) {
        options.headers['X-OpenClaw-Session'] = req.headers['x-openclaw-session'];
    }
    if (req.headers['authorization']) {
        options.headers['Authorization'] = req.headers['authorization'];
    }

    const proxyReq = http.request(options, (proxyRes) => {
        res.status(proxyRes.statusCode);
        const isStream = req.body && req.body.stream === true;

        if (isStream) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            proxyRes.on('error', (err) => {
                console.error('[Proxy] Stream error:', err.message);
                if (!res.headersSent) res.status(502).json({ error: 'Gateway stream error' });
                else res.end();
            });
            proxyRes.pipe(res);
        } else {
            const MAX_RESPONSE = 4 * 1024 * 1024;
            let data = '';
            let oversized = false;
            proxyRes.on('data', (chunk) => {
                if (oversized) return;
                data += chunk;
                if (data.length > MAX_RESPONSE) {
                    oversized = true;
                    proxyRes.destroy();
                    res.status(502).json({ error: 'Gateway response too large' });
                }
            });
            proxyRes.on('end', () => {
                if (oversized) return;
                const upstreamType = (proxyRes.headers['content-type'] || '').split(';')[0].trim();
                const safeType = (upstreamType === 'application/json' || upstreamType === 'text/plain')
                    ? upstreamType
                    : 'application/json';
                res.setHeader('Content-Type', safeType);
                res.send(data);
            });
        }
    });

    proxyReq.on('timeout', () => {
        proxyReq.destroy();
        if (!res.headersSent) res.status(504).json({ error: 'Gateway timeout' });
    });

    proxyReq.on('error', (err) => {
        console.error('Gateway error:', err.message);
        if (!res.headersSent) res.status(502).json({ error: 'Could not reach OpenClaw gateway' });
    });

    proxyReq.write(postData);
    proxyReq.end();
});

app.listen(PORT, () => {
    console.log(`OpenClaw proxy server running at http://localhost:${PORT}`);
    console.log(`Forwarding /api/chat/completions -> http://${GATEWAY_HOST}:${GATEWAY_PORT}/chat/completions`);
});
