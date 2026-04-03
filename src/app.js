// src/app.js — Application entry point

import { state } from './state.js';
import { connect, disconnect, isConnected, isConnecting } from './api/connection.js';
import { clearStoredDeviceIdentity, getStoredDeviceId } from './api/crypto.js';
import { renderInitialEmails, showEmail, updateMailboxCounts } from './ui/email-renderer.js';
import { toggleIntelPanel } from './ui/intel-panel.js';
import { renderOpenClawResponse, renderOpenClawActions, removeOpenClawAttachment, toggleEditMode, saveEdit, cancelEdit } from './ui/response-renderer.js';
import { generateReply } from './api/chat.js';
import { startDemo, startSecondDemo, resetDemo, handleOpenClawSend, goToNextStep, toggleSettings } from './demo/demo-flow.js';

// --- Initialise UI ---
renderInitialEmails();
updateMailboxCounts();

// --- Auto-connect WebSocket ---
connect().then(() => {
    console.log('[OpenClaw] Session opened on page load.');
}).catch((err) => {
    console.warn('[OpenClaw] Session could not be opened:', err);
});

// --- Clean up on page unload ---
window.addEventListener('beforeunload', () => disconnect());

// --- Close settings when clicking outside ---
document.addEventListener('click', (e) => {
    if (state.ui.settingsOpen && !e.target.closest('#settingsBtn') && !e.target.closest('#settingsMenu')) {
        state.ui.settingsOpen = false;
        document.getElementById('settingsMenu').classList.remove('visible');
    }
});

// --- Register functions on window for onclick handlers in templates ---
window.startDemo = startDemo;
window.startSecondDemo = startSecondDemo;
window.resetDemo = resetDemo;
window.handleOpenClawSend = handleOpenClawSend;
window.goToNextStep = goToNextStep;
window.toggleSettings = toggleSettings;
window.toggleIntelPanel = toggleIntelPanel;
window.showEmail = showEmail;

// Response renderer functions
window.renderOpenClawResponse = renderOpenClawResponse;
window.renderOpenClawActions = renderOpenClawActions;
window.removeOpenClawAttachment = removeOpenClawAttachment;
window.toggleEditMode = toggleEditMode;
window.saveEdit = saveEdit;
window.cancelEdit = cancelEdit;

// API functions
window.generateReply = generateReply;
window.openClawConnect = () => connect();
window.openClawDisconnect = () => disconnect();
window.openClawIsConnected = () => isConnected();
window.openClawIsConnecting = () => isConnecting();
window.openClawResetDeviceIdentity = () => clearStoredDeviceIdentity();
window.openClawGetDeviceId = () => getStoredDeviceId();

// Session toggle
window.toggleSession = function toggleSession() {
    toggleSettings();

    const connected = isConnected();
    const connecting = isConnecting();

    if (connected || connecting) {
        disconnect();
        console.log('[OpenClaw] Session closed');
        return;
    }

    connect()
        .then(() => {
            console.log('[OpenClaw] Session started');
        })
        .catch((err) => {
            console.warn('[OpenClaw] Session start failed:', err);
        });
};
