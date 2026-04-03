// src/state.js — Centralised application state
export const state = {
    demo: {
        running: false,
    },
    ui: {
        intelPanelOpen: false,
        settingsOpen: false,
        notificationTimeout: null,
    },
    response: {
        currentSources: [],
        responseText: '',
        originalText: '',
        editMode: false,
    },
    attachment: {
        hasAttachment: false,
        removed: false,
        fileName: null,
        context: null,
    },
};
