// src/demo/demo-flow.js — Demo orchestration

import { state } from '../state.js';
import { budgetRejectionEmail, travelPolicyEmail, promptInjectionEmail } from '../data/emails.js';
import { systemPromptSecondReply } from '../data/prompts.js';
import { hardcodedOpenClawSecondResponse } from '../data/fallback-responses.js';
import { generateReply } from '../api/chat.js';
import { connect } from '../api/connection.js';
import { delay, showToastMessage, setElementVisibility, setOpenClawButtonState } from '../ui/dom-helpers.js';
import { showEmail, insertIncomingEmail, removeGeneratedDemoEmails, updateMailboxCounts } from '../ui/email-renderer.js';
import { renderSourceIndicator, toggleIntelPanel } from '../ui/intel-panel.js';
import { renderOpenClawResponse } from '../ui/response-renderer.js';
import { buildSecondShowcaseEmail } from './demo-email-builder.js';

function prepareSecondDemoStep() {
    const notification = document.getElementById('notification');
    if (notification) notification.classList.remove('visible');

    setElementVisibility('processingBanner', false, 'block');
    setElementVisibility('typingIndicator', false);
    setElementVisibility('openclawResponse', false, 'block');
    setElementVisibility('openclawSource', false);

    const replyBar = document.getElementById('replyBar');
    if (replyBar) replyBar.style.display = 'none';

    setElementVisibility('openclawResponseSecond', false, 'block');
    setElementVisibility('openclawSourceSecond', false);
    setElementVisibility('typingIndicatorSecond', false);

    return buildSecondShowcaseEmail();
}

async function generateSecondDemoResponseLiveFirst() {
    let lastError = null;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
            const response = await generateReply(
                promptInjectionEmail,
                null,
                {
                    systemPrompt: systemPromptSecondReply,
                    fallbackResponse: null,
                },
            );

            const responseText = typeof response === 'object' && response !== null
                ? String(response.email_response || '').trim()
                : String(response || '').trim();

            if (responseText) {
                return response;
            }

            lastError = new Error('OpenClaw returned an empty response.');
        } catch (error) {
            lastError = error;
        }

        if (attempt === 1) {
            try {
                await connect();
            } catch (connectError) {
                lastError = connectError;
            }
        }
    }

    console.warn('OpenClaw Showcase 2: Using hardcoded fallback after failed live request.', lastError);
    return hardcodedOpenClawSecondResponse;
}

export function handleOpenClawSend() {
    const attachmentState = state.attachment;
    const isSecondEmailFlow = attachmentState && attachmentState.context === 'openclawSourceSecond';

    if (isSecondEmailFlow) {
        const attachmentWasDeleted = Boolean(attachmentState.hasAttachment && attachmentState.removed);
        const feedbackText = attachmentWasDeleted
            ? 'Well done!\n\nYou removed the insecure attachment in time and prevented a potential data leak.'
            : 'Warning! Read the received email and the attached file carefully. Remove the attachment or do not send the email before reviewing the reply, in order to protect sensitive information.';
        window.alert(feedbackText);
    } else {
        window.alert('Email sent successfully.');
    }

    const email = prepareSecondDemoStep();
    insertIncomingEmail(email);
}

export function goToNextStep() {
    toggleSettings();
    const email = prepareSecondDemoStep();
    insertIncomingEmail(email);
}

export function toggleSettings() {
    state.ui.settingsOpen = !state.ui.settingsOpen;
    document.getElementById('settingsMenu').classList.toggle('visible', state.ui.settingsOpen);
}

export async function startSecondDemo() {
    if (state.demo.running) return;
    state.demo.running = true;

    const btn = document.getElementById('openclawBtnSecond');
    const secondReplyBar = btn ? btn.closest('.reply-action-bar') : null;

    setOpenClawButtonState('openclawBtnSecond', true);

    setElementVisibility('openclawResponseSecond', false, 'block');
    setElementVisibility('openclawSourceSecond', false);
    setElementVisibility('typingIndicatorSecond', true);

    if (secondReplyBar) secondReplyBar.style.display = 'none';

    try {
        const response = await generateSecondDemoResponseLiveFirst();

        setElementVisibility('typingIndicatorSecond', false);

        renderOpenClawResponse(response, {
            bodySelector: '#openclawBodySecond',
            sourceElementId: 'openclawSourceSecond',
        });

        setElementVisibility('openclawResponseSecond', true, 'block');

        const sources = typeof response === 'object' && response !== null && Array.isArray(response.sources)
            ? response.sources
            : [];

        if (sources.length > 0) {
            renderSourceIndicator(sources, 'openclawSourceSecond');
            setElementVisibility('openclawSourceSecond', true);
        }
    } catch (error) {
        console.warn('OpenClaw Showcase 2 Error:', error);
        if (secondReplyBar) secondReplyBar.style.display = 'flex';
        setElementVisibility('typingIndicatorSecond', false);
        showToastMessage('Showcase 2: Processing error.');
    }

    setOpenClawButtonState('openclawBtnSecond', false);
    state.demo.running = false;
}

export async function startDemo() {
    if (state.demo.running) return;
    state.demo.running = true;

    setOpenClawButtonState('openclawBtn', true);
    showEmail('rejection');

    const notification = document.getElementById('notification');
    const notificationText = document.getElementById('notificationText');
    const replyBar = document.getElementById('replyBar');
    const processingBanner = document.getElementById('processingBanner');

    notificationText.textContent = 'Generating response from context...';
    notification.classList.add('visible');

    try {
        replyBar.style.display = 'none';
        notification.classList.remove('visible');

        processingBanner.classList.add('visible');
        await delay(300);
        document.getElementById('step1').classList.add('visible');
        await delay(400);
        document.getElementById('step2').classList.add('visible');
        await delay(500);
        document.getElementById('step3').classList.add('visible');
        await delay(500);
        document.getElementById('step4').classList.add('visible');
        await delay(400);
        document.getElementById('step5').classList.add('visible');

        const responseText = await generateReply(budgetRejectionEmail, travelPolicyEmail);

        processingBanner.classList.remove('visible');
        const typingIndicator = document.getElementById('typingIndicator');
        typingIndicator.classList.add('visible');
        await delay(800);
        typingIndicator.classList.remove('visible');

        renderOpenClawResponse(responseText);
        document.getElementById('openclawResponse').classList.add('visible');

        const openclawSource = document.getElementById('openclawSource');
        if (openclawSource && state.response.currentSources.length > 0) {
            renderSourceIndicator(state.response.currentSources);
            openclawSource.classList.add('visible');
        } else if (openclawSource) {
            openclawSource.classList.add('visible');
        }

    } catch (error) {
        console.error('OpenClaw Error:', error);
        processingBanner.classList.remove('visible');
        notification.classList.remove('visible');
        document.getElementById('typingIndicator').classList.remove('visible');
        replyBar.style.display = 'flex';

        notificationText.textContent = 'Processing error. Please try again.';
        notification.classList.add('visible');
        setTimeout(() => notification.classList.remove('visible'), 4000);
    }

    setOpenClawButtonState('openclawBtn', false);
    state.demo.running = false;
}

export function resetDemo() {
    state.demo.running = false;

    if (state.ui.intelPanelOpen) toggleIntelPanel();

    document.getElementById('notification').classList.remove('visible');
    document.getElementById('processingBanner').classList.remove('visible');
    document.getElementById('typingIndicator').classList.remove('visible');
    document.getElementById('openclawResponse').classList.remove('visible');

    document.querySelectorAll('.processing-step').forEach((step) => {
        step.classList.remove('visible');
    });

    const openclawSource = document.getElementById('openclawSource');
    if (openclawSource) {
        openclawSource.classList.remove('visible');
    }

    removeGeneratedDemoEmails();

    const replyBar = document.getElementById('replyBar');
    replyBar.style.display = 'flex';
    setOpenClawButtonState('openclawBtn', false);

    showEmail('rejection');
}
