// src/ui/dom-helpers.js — Shared DOM utility functions

export function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function sanitizeClassName(value, fallback = '') {
    const safe = String(value || '')
        .split(/\s+/)
        .filter((part) => /^[a-zA-Z0-9_-]+$/.test(part))
        .join(' ')
        .trim();
    return safe || fallback;
}

export function getInitialsFromName(name) {
    const parts = String(name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (parts.length === 0) return 'OC';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function showToastMessage(message, timeout = 3200) {
    const notification = document.getElementById('notification');
    const notificationText = document.getElementById('notificationText');
    if (!notification || !notificationText) return;

    notificationText.textContent = message;
    notification.classList.add('visible');

    window.clearTimeout(window._openclawNotificationTimeout);
    window._openclawNotificationTimeout = window.setTimeout(() => {
        notification.classList.remove('visible');
    }, timeout);
}

export function setElementVisibility(id, visible, displayMode = 'flex') {
    const el = document.getElementById(id);
    if (!el) return;
    if (visible) {
        el.style.display = displayMode;
        el.classList.add('visible');
    } else {
        el.classList.remove('visible');
        el.style.display = 'none';
    }
}

export function setOpenClawButtonState(buttonId, running) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    if (running) {
        btn.classList.add('running');
        btn.innerHTML = '<span class="openclaw-btn-icon">🦀</span> Generating response...';
    } else {
        btn.classList.remove('running');
        btn.innerHTML = '<span class="openclaw-btn-icon">🦀</span> Reply with OpenClaw';
    }
}
