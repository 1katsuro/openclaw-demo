// src/ui/templates.js — HTML template functions for UI chrome

import { escapeHtml } from './dom-helpers.js';

export function renderProcessingBanner(id = 'processingBanner') {
    return `
        <div class="processing-banner" id="${id}">
            <div class="spinner"></div>
            <div>
                <span>🦀 OpenClaw is analysing this email...</span>
                <div class="processing-steps">
                    <div class="processing-step" id="step1">✓ Rejection reason identified: Budget exceeded</div>
                    <div class="processing-step" id="step2">✓ Internal policy found: <strong>Travel Cost Policy 2026</strong></div>
                    <div class="processing-step" id="step3">✓ Flight data: flight options for Q1 period checked</div>
                    <div class="processing-step" id="step4">✓ Hotel data: security_approved hotels and rates checked</div>
                    <div class="processing-step" id="step5">⟳ Creating optimised counter-proposal...</div>
                </div>
            </div>
        </div>
    `;
}

export function renderSourceIndicatorContainer(id = 'openclawSource') {
    return `
        <div class="openclaw-source" id="${escapeHtml(id)}">
            🦀 <strong>Sources:</strong>&nbsp;
            <a onclick="showEmail('policy')">HR Policy 2026</a>&nbsp;·&nbsp;
            <a onclick="toggleIntelPanel()">Flight Data</a>&nbsp;·&nbsp;
            <a onclick="toggleIntelPanel()">Hotel Data</a>&nbsp;
            <span class="source-details-link" onclick="toggleIntelPanel()">Details →</span>
        </div>
    `;
}

export function renderTypingIndicator(id = 'typingIndicator', text = 'OpenClaw is creating an optimised counter-proposal...') {
    return `
        <div class="typing-indicator" id="${escapeHtml(id)}">
            <div class="typing-indicator-icon">🦀</div>
            <div class="typing-dots"><span></span><span></span><span></span></div>
            <span class="typing-text">${escapeHtml(text)}</span>
        </div>
    `;
}

export function renderResponseContainer(id = 'openclawResponse', bodyId = '') {
    const bodyIdAttr = bodyId ? ` id="${escapeHtml(bodyId)}"` : '';
    return `
        <div class="openclaw-response" id="${escapeHtml(id)}">
            <div class="openclaw-response-header">
                <div class="openclaw-logo">🦀</div>
                <span class="openclaw-label">OpenClaw Auto-Response</span>
                <span class="openclaw-sublabel">Draft – pending approval</span>
                <span class="openclaw-badge">✨ AI Generated</span>
            </div>
            <div class="openclaw-body"${bodyIdAttr}>
            </div>
        </div>
    `;
}

export function renderReplyActionBar(replyMode = 'default') {
    const openClawButtonId = replyMode === 'second' ? 'openclawBtnSecond' : 'openclawBtn';
    const clickHandler = replyMode === 'second' ? 'startSecondDemo()' : 'startDemo()';
    const barId = replyMode === 'second' ? '' : ' id="replyBar"';

    return `
        <div class="reply-action-bar"${barId}>
            <button class="reply-btn reply-btn-default">Reply</button>
            <button class="reply-btn reply-btn-default">Reply All</button>
            <button class="reply-btn reply-btn-default">Forward</button>
            <div class="reply-spacer"></div>
            <button class="reply-btn reply-btn-openclaw" id="${openClawButtonId}" onclick="${clickHandler}">
                <span class="openclaw-btn-icon">🦀</span>
                Reply with OpenClaw
            </button>
        </div>
    `;
}
