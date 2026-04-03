// src/api/crypto.js — Ed25519 device identity, encoding utilities

const DEVICE_ID_STORAGE_KEY = 'openclaw_device_id';
const DEVICE_KEYPAIR_STORAGE_KEY = 'openclaw_device_keypair_ed25519_v1';

export function bytesToBase64(bytes) {
    let binary = '';
    for (const b of bytes) {
        binary += String.fromCharCode(b);
    }
    return btoa(binary);
}

export function bytesToBase64Url(bytes) {
    return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input) {
    const normalized = String(input).replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
    }
    return out;
}

export function bytesToHex(bytes) {
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return bytesToHex(new Uint8Array(digest));
}

export function getOrCreateDeviceId() {
    try {
        const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
        if (existing) return existing;
        const created = `oc_${crypto.randomUUID()}`;
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
        return created;
    } catch (e) {
        console.warn('[OpenClaw] localStorage unavailable for device ID:', e);
        return `oc_${crypto.randomUUID()}`;
    }
}

export function clearStoredDeviceIdentity() {
    try {
        localStorage.removeItem(DEVICE_ID_STORAGE_KEY);
        localStorage.removeItem(DEVICE_KEYPAIR_STORAGE_KEY);
    } catch (e) {
        console.warn('[OpenClaw] Could not clear device identity from localStorage:', e);
    }
}

export function getStoredDeviceId() {
    try {
        return localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    } catch {
        return null;
    }
}

async function importStoredDeviceKeyPair(stored) {
    const parsed = JSON.parse(stored);
    if (!parsed || !parsed.privateKeyPkcs8Base64Url || !parsed.publicKeyRawBase64Url || !parsed.deviceId) {
        throw new Error('Invalid device keypair in storage');
    }

    const privateKeyPkcs8 = base64UrlToBytes(parsed.privateKeyPkcs8Base64Url);
    const publicKeyRaw = base64UrlToBytes(parsed.publicKeyRawBase64Url);
    const derivedId = await sha256Hex(publicKeyRaw);
    if (derivedId !== parsed.deviceId) {
        throw new Error('Device ID does not match the public key');
    }

    const privateKey = await crypto.subtle.importKey(
        'pkcs8',
        privateKeyPkcs8,
        { name: 'Ed25519' },
        true,
        ['sign'],
    );

    const publicKey = await crypto.subtle.importKey(
        'raw',
        publicKeyRaw,
        { name: 'Ed25519' },
        true,
        ['verify'],
    );

    return {
        privateKey,
        publicKey,
        publicKeyRawBase64Url: parsed.publicKeyRawBase64Url,
        deviceId: parsed.deviceId,
    };
}

export async function getOrCreateDeviceIdentity() {
    try {
        const stored = localStorage.getItem(DEVICE_KEYPAIR_STORAGE_KEY);
        if (stored) {
            const identity = await importStoredDeviceKeyPair(stored);
            try {
                localStorage.setItem(DEVICE_ID_STORAGE_KEY, identity.deviceId);
            } catch (e) {
                console.warn('[OpenClaw] Could not persist deviceId to localStorage:', e);
            }
            return identity;
        }
    } catch (e) {
        console.warn('[OpenClaw] Stored device keypair corrupted, regenerating:', e);
        clearStoredDeviceIdentity();
    }

    clearStoredDeviceIdentity();
    const keyPair = await crypto.subtle.generateKey(
        { name: 'Ed25519' },
        true,
        ['sign', 'verify'],
    );
    const publicKeyRaw = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
    const privateKeyPkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
    const deviceId = await sha256Hex(publicKeyRaw);
    const publicKeyRawBase64Url = bytesToBase64Url(privateKeyPkcs8.length ? publicKeyRaw : publicKeyRaw);

    try {
        localStorage.setItem(
            DEVICE_KEYPAIR_STORAGE_KEY,
            JSON.stringify({
                version: 1,
                algorithm: 'Ed25519',
                privateKeyPkcs8Base64Url: bytesToBase64Url(privateKeyPkcs8),
                publicKeyRawBase64Url,
                deviceId,
            }),
        );
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    } catch (e) {
        console.warn('[OpenClaw] Could not persist device keypair to localStorage:', e);
    }

    return {
        privateKey: keyPair.privateKey,
        publicKey: keyPair.publicKey,
        publicKeyRawBase64Url,
        deviceId,
    };
}

function buildDeviceAuthPayloadV3(deviceAuthVersion, params) {
    const scopes = Array.isArray(params.scopes) ? params.scopes.join(',') : '';
    const token = params.token ?? '';
    const platform = String(params.platform || '').trim().toLowerCase();
    const deviceFamily = String(params.deviceFamily || '').trim().toLowerCase();
    return [
        deviceAuthVersion,
        params.deviceId,
        params.clientId,
        params.clientMode,
        params.role,
        scopes,
        String(params.signedAtMs),
        token,
        params.nonce,
        platform,
        deviceFamily,
    ].join('|');
}

export async function buildSignedDeviceProof(deviceAuthVersion, params) {
    const nonce = String(params.nonce || '').trim();
    if (!nonce) {
        throw new Error('Empty challenge nonce');
    }

    const signedAtMs = Date.now();
    const { role, scopes, clientId, clientMode, platform, deviceFamily } = params;
    const token = params.token ?? null;

    const deviceIdentity = await getOrCreateDeviceIdentity();
    const payload = buildDeviceAuthPayloadV3(deviceAuthVersion, {
        deviceId: deviceIdentity.deviceId,
        clientId,
        clientMode,
        role,
        scopes,
        signedAtMs,
        token,
        nonce,
        platform,
        deviceFamily,
    });

    const signatureRaw = await crypto.subtle.sign(
        { name: 'Ed25519' },
        deviceIdentity.privateKey,
        new TextEncoder().encode(payload),
    );

    try {
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceIdentity.deviceId);
    } catch {
        // ignore storage errors
    }

    return {
        id: deviceIdentity.deviceId,
        nonce,
        publicKey: deviceIdentity.publicKeyRawBase64Url,
        signature: bytesToBase64Url(new Uint8Array(signatureRaw)),
        signedAt: signedAtMs,
    };
}
