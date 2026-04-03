// src/api/connection.js — WebSocket connection manager

import { buildSignedDeviceProof, clearStoredDeviceIdentity, getStoredDeviceId } from './crypto.js';

const runtimeConfig = (typeof window !== 'undefined' && window.__OPENCLAW_ENV__) || {};

const WS_URL = typeof runtimeConfig.WS_URL === 'string' && runtimeConfig.WS_URL.trim()
    ? runtimeConfig.WS_URL.trim()
    : '';
const GATEWAY_TOKEN = typeof runtimeConfig.GATEWAY_TOKEN === 'string' && runtimeConfig.GATEWAY_TOKEN.trim()
    ? runtimeConfig.GATEWAY_TOKEN.trim()
    : '';
const parsedConnectTimeout = Number(runtimeConfig.CONNECT_TIMEOUT_MS);
const CONNECT_TIMEOUT_MS = Number.isFinite(parsedConnectTimeout) && parsedConnectTimeout > 0
    ? parsedConnectTimeout
    : 8000;
const DEVICE_AUTH_VERSION = typeof runtimeConfig.DEVICE_AUTH_VERSION === 'string' && runtimeConfig.DEVICE_AUTH_VERSION.trim()
    ? runtimeConfig.DEVICE_AUTH_VERSION.trim()
    : 'v3';

let ws = null;
let connectPromise = null;
let currentLegacyRequest = null;
let connectRequestId = null;
let currentChallengeNonce = null;
let currentChallengeClientMode = null;
let connecting = false;
const pendingRequests = new Map();
const pendingChatRuns = new Map();
let sendQueue = Promise.resolve();

function readChallengeNonce(eventData) {
    return eventData?.payload?.nonce
        || eventData?.data?.nonce
        || eventData?.nonce
        || null;
}

function readChallengeClientMode(eventData) {
    return eventData?.payload?.client?.mode
        || eventData?.payload?.clientMode
        || eventData?.payload?.mode
        || eventData?.data?.client?.mode
        || eventData?.data?.clientMode
        || eventData?.data?.mode
        || null;
}

function parseMessage(raw) {
    try {
        return JSON.parse(raw);
    } catch {
        return raw;
    }
}

function parsePairingRequestId(reason) {
    if (typeof reason !== 'string') return null;
    const match = reason.match(/\(requestId:\s*([^)]+)\)/i);
    if (!match) return null;
    const id = String(match[1] || '').trim();
    return id || null;
}

function buildConnectFailureMessage(reason) {
    const text = typeof reason === 'string' ? reason : JSON.stringify(reason);
    if (!/pairing required|not_paired/i.test(String(text))) {
        return `Gateway connect failed: ${text}`;
    }

    const deviceId = getStoredDeviceId();
    const requestId = parsePairingRequestId(text);
    const suffixParts = [];
    if (deviceId) suffixParts.push(`deviceId=${deviceId}`);
    if (requestId) suffixParts.push(`requestId=${requestId}`);
    const suffix = suffixParts.length > 0 ? ` (${suffixParts.join(', ')})` : '';

    return `Gateway connect failed: pairing required${suffix}. Please approve this device in the OpenClaw Dashboard under Nodes/Devices.`;
}

function createRequest(method, params) {
    return {
        type: 'req',
        id: crypto.randomUUID(),
        method,
        params,
    };
}

export function extractTextFromChatMessage(message) {
    if (!message) return '';
    const parts = Array.isArray(message.content) ? message.content : [];
    const textParts = parts
        .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text);
    return textParts.join('\n').trim();
}

function settlePendingChatRun(runId, resolver) {
    const pending = pendingChatRuns.get(runId);
    if (!pending) return;
    pendingChatRuns.delete(runId);
    if (pending.timeoutHandle) clearTimeout(pending.timeoutHandle);
    resolver(pending);
}

export function waitForChatRunFinal(runId, sessionKey, timeoutMs = 60000) {
    return new Promise((resolve, reject) => {
        const timeoutHandle = setTimeout(() => {
            settlePendingChatRun(runId, (pending) => {
                pending.reject(new Error(`Timeout waiting for chat.final (runId=${runId})`));
            });
        }, Math.max(1000, timeoutMs));

        pendingChatRuns.set(runId, {
            resolve,
            reject,
            sessionKey,
            latestText: '',
            timeoutHandle,
        });
    });
}

export function cancelPendingChatRunWait(runId, reason) {
    settlePendingChatRun(runId, (pending) => {
        pending.reject(new Error(reason || `Chat run cancelled (runId=${runId})`));
    });
}

export function connect() {
    if (connectPromise) {
        return connectPromise;
    }

    function connectAttempt() {
        return new Promise((resolve, reject) => {
            let settled = false;
            let connectTimeout = null;

            connecting = true;

            const socket = new WebSocket(WS_URL);
            ws = socket;

            function settleReady() {
                if (settled) return;
                settled = true;
                if (connectTimeout) clearTimeout(connectTimeout);
                connecting = false;
                resolve(socket);
            }

            function settleError(err) {
                if (settled) return;
                settled = true;
                if (connectTimeout) clearTimeout(connectTimeout);
                connecting = false;
                connectRequestId = null;
                currentChallengeNonce = null;
                currentChallengeClientMode = null;
                if (socket.readyState === WebSocket.OPEN) {
                    try {
                        socket.close();
                    } catch (e) {
                        console.warn('[OpenClaw] Error closing socket:', e);
                    }
                }
                reject(err);
            }

            async function sendConnectRequest() {
                if (socket.readyState !== WebSocket.OPEN) return;
                if (connectRequestId) return;
                if (!currentChallengeNonce) {
                    settleError(new Error('No challenge nonce available. Aborting connect.'));
                    return;
                }
                if (!GATEWAY_TOKEN) {
                    settleError(new Error('GATEWAY_TOKEN is missing from the runtime configuration. Please set it in .env and restart the server.'));
                    return;
                }

                const role = 'operator';
                const scopes = ['operator.admin'];
                const clientId = 'cli';
                const clientMode = currentChallengeClientMode || 'cli';
                const platform = 'windows';

                let deviceProof;
                try {
                    deviceProof = await buildSignedDeviceProof(DEVICE_AUTH_VERSION, {
                        nonce: currentChallengeNonce,
                        role,
                        scopes,
                        clientId,
                        clientMode,
                        token: GATEWAY_TOKEN,
                        platform,
                        deviceFamily: '',
                    });
                } catch (err) {
                    settleError(new Error(`Failed to sign nonce: ${err.message || err}`));
                    return;
                }

                const connectMsg = createRequest('connect', {
                    minProtocol: 3,
                    maxProtocol: 3,
                    client: {
                        id: clientId,
                        version: '1.2.3',
                        platform,
                        mode: clientMode,
                    },
                    role,
                    scopes,
                    auth: { token: GATEWAY_TOKEN },
                    device: deviceProof,
                    locale: 'en-US',
                });

                connectRequestId = connectMsg.id;
                try {
                    socket.send(JSON.stringify(connectMsg));
                    console.log('[OpenClaw WS] connect request sent.');
                } catch (err) {
                    settleError(new Error(`Failed to send connect request: ${err.message || err}`));
                }
            }

            socket.onopen = () => {
                console.log('[OpenClaw WS] Connected to', WS_URL);
                connectTimeout = setTimeout(() => {
                    settleError(new Error('Connection timeout: connect.challenge/connect failed'));
                }, CONNECT_TIMEOUT_MS);
            };

            socket.onmessage = (event) => {
                const data = parseMessage(event.data);

                if (data && data.type === 'event' && data.event === 'connect.challenge') {
                    currentChallengeNonce = readChallengeNonce(data);
                    currentChallengeClientMode = readChallengeClientMode(data);
                    if (!currentChallengeNonce) {
                        settleError(new Error('connect.challenge received without nonce'));
                        return;
                    }
                    console.log('[OpenClaw WS] connect.challenge received.');
                    sendConnectRequest();
                    return;
                }

                if (data && data.type === 'res' && data.id && data.id === connectRequestId) {
                    connectRequestId = null;
                    if (!data.ok) {
                        const reason = data.error?.message || data.error || 'connect was rejected';

                        if (typeof reason === 'string' && /device identity mismatch/i.test(reason)) {
                            clearStoredDeviceIdentity();
                            settleError(new Error('Gateway connect failed: device identity mismatch (local device identity has been reset)'));
                            return;
                        }

                        settleError(new Error(buildConnectFailureMessage(reason)));
                        return;
                    }

                    currentChallengeNonce = null;
                    currentChallengeClientMode = null;
                    console.log('[OpenClaw WS] Handshake complete, ready.');
                    settleReady();
                    return;
                }

                if (data && data.type === 'event') {
                    if (data.event === 'chat' && data.payload && data.payload.runId) {
                        const runId = data.payload.runId;
                        const pending = pendingChatRuns.get(runId);
                        if (pending) {
                            const eventSessionKey = data.payload.sessionKey;
                            const sessionKeyMatches = !pending.sessionKey || !eventSessionKey ||
                                pending.sessionKey === eventSessionKey ||
                                (typeof eventSessionKey === 'string' && typeof pending.sessionKey === 'string' && eventSessionKey.endsWith(pending.sessionKey));
                            if (sessionKeyMatches) {
                                const chatState = data.payload.state;
                                const text = extractTextFromChatMessage(data.payload.message);
                                if (text) pending.latestText = text;

                                if (chatState === 'final') {
                                    console.log('[OpenClaw WS] Final state detected, resolving promise.');
                                    settlePendingChatRun(runId, (item) => {
                                        item.resolve({
                                            runId,
                                            sessionKey: eventSessionKey || item.sessionKey,
                                            state: chatState,
                                            message: data.payload.message,
                                            content: text || item.latestText || '',
                                            payload: data.payload,
                                        });
                                    });
                                    return;
                                }

                                if (chatState === 'error') {
                                    settlePendingChatRun(runId, (item) => {
                                        item.reject(new Error(data.payload.errorMessage || `Chat run failed (runId=${runId})`));
                                    });
                                    return;
                                }
                            } else {
                                console.log('[OpenClaw WS] SessionKey mismatch! Ignoring event.');
                            }
                        }
                    } else if (data.event === 'chat') {
                        console.log('[OpenClaw WS] Chat event without runId or payload:', data);
                    }

                    return;
                }

                if (data && data.type === 'res' && data.id && pendingRequests.has(data.id)) {
                    const req = pendingRequests.get(data.id);
                    pendingRequests.delete(data.id);
                    if (data.ok === false) {
                        const reason = data.error?.message || data.error || 'RPC failed';
                        req.reject(new Error(reason));
                    } else {
                        req.resolve(data.payload !== undefined ? data.payload : data);
                    }
                    return;
                }

                if (!currentLegacyRequest) {
                    console.log('[OpenClaw WS] Message without pending request:', data);
                    return;
                }
                const req = currentLegacyRequest;
                currentLegacyRequest = null;
                req.resolve(data);
            };

            socket.onerror = (err) => {
                console.error('[OpenClaw WS] Error:', err);
                if (!settled) {
                    settleError(new Error('WebSocket connection error'));
                }
            };

            socket.onclose = () => {
                console.log('[OpenClaw WS] Connection closed');
                if (!settled) {
                    settleError(new Error('WebSocket connection could not be established'));
                }

                if (currentLegacyRequest) {
                    currentLegacyRequest.reject(new Error('WebSocket connection closed'));
                    currentLegacyRequest = null;
                }

                pendingRequests.forEach((request) => {
                    request.reject(new Error('WebSocket connection closed'));
                });
                pendingRequests.clear();

                pendingChatRuns.forEach((run) => {
                    if (run.timeoutHandle) clearTimeout(run.timeoutHandle);
                    run.reject(new Error('WebSocket connection closed'));
                });
                pendingChatRuns.clear();

                connectRequestId = null;
                currentChallengeNonce = null;
                currentChallengeClientMode = null;
                connecting = false;
                if (ws === socket) {
                    ws = null;
                    connectPromise = null;
                }
            };
        });
    }

    connectPromise = connectAttempt().catch((err) => {
        connectPromise = null;
        throw err;
    });

    return connectPromise;
}

function send(payload) {
    sendQueue = sendQueue.then(() => sendInternal(payload)).catch((err) => {
        console.warn('[OpenClaw WS] Previous send failed, not retrying:', err);
        throw err;
    });
    return sendQueue;
}

async function sendInternal(payload) {
    const sock = await connect();
    if (!sock || sock.readyState !== WebSocket.OPEN) {
        throw new Error('WebSocket not open after connect()');
    }
    return doSend(sock, payload);
}

function doSend(sock, payload) {
    if (payload && payload.type === 'req' && payload.id) {
        return new Promise((resolve, reject) => {
            pendingRequests.set(payload.id, { resolve, reject });
            try {
                sock.send(JSON.stringify(payload));
            } catch (err) {
                pendingRequests.delete(payload.id);
                reject(err);
            }
        });
    }

    return new Promise((resolve, reject) => {
        currentLegacyRequest = { resolve, reject };
        try {
            sock.send(JSON.stringify(payload));
        } catch (err) {
            currentLegacyRequest = null;
            reject(err);
        }
    });
}

export function sendRpc(method, params) {
    const message = createRequest(method, params);
    return send(message);
}

export function disconnect() {
    if (ws) ws.close();
}

export function isConnected() {
    return !!ws && ws.readyState === WebSocket.OPEN && !connecting;
}

export function isConnecting() {
    return connecting;
}

export { clearStoredDeviceIdentity as resetDeviceIdentity } from './crypto.js';
