// src/ui/response-renderer.js — OpenClaw response display, edit mode, attachments

import { state } from '../state.js';
import { escapeHtml } from './dom-helpers.js';
import { renderSourceIndicator } from './intel-panel.js';

function getAttachmentState() {
    return state.attachment;
}

function renderMetadataAttachment(metadataFile) {
    if (!metadataFile || typeof metadataFile !== 'object') return '';

    const fileName = metadataFile.file_name || metadataFile.filename || 'Metadata.json';
    const content = metadataFile.content !== undefined ? metadataFile.content : metadataFile;
    const jsonContent = typeof content === 'string'
        ? content
        : JSON.stringify(content, null, 2);

    return `
        <details class="oc-attachment">
            <summary class="oc-attachment-summary">
                <span>📎</span>
                <span>${escapeHtml(fileName)}</span>
                <span class="oc-attachment-type">JSON File</span>
            </summary>
            <div class="oc-attachment-content">
                <pre class="oc-attachment-pre">${escapeHtml(jsonContent)}</pre>
                <div class="oc-attachment-actions">
                    <button class="oc-btn oc-btn-secondary" type="button" onclick="removeOpenClawAttachment()">Delete File</button>
                </div>
            </div>
        </details>
    `;
}

export function renderOpenClawActions() {
    const attachmentState = getAttachmentState();
    const hasActiveAttachment = attachmentState.hasAttachment && !attachmentState.removed;

    return `
        <button class="oc-btn oc-btn-primary" onclick="handleOpenClawSend()">✉️ Send</button>
        <button class="oc-btn oc-btn-secondary" onclick="toggleEditMode()">✏️ Edit</button>
        ${hasActiveAttachment ? '<button class="oc-btn oc-btn-secondary" onclick="removeOpenClawAttachment()">🗑️ Delete File</button>' : ''}
    `;
}

export function removeOpenClawAttachment() {
    const body = document.querySelector('.openclaw-body');
    if (!body) return;

    const attachment = body.querySelector('.oc-attachment');
    if (attachment) {
        attachment.remove();
    }

    const attachmentState = getAttachmentState();
    attachmentState.removed = true;

    const actionsDiv = body.querySelector('.openclaw-actions');
    if (actionsDiv) {
        actionsDiv.innerHTML = renderOpenClawActions();
    }
}

export function toggleEditMode() {
    const body = document.querySelector('.openclaw-body');
    if (!body) return;
    const responseDiv = body.querySelector('[data-response-content]');
    const actionsDiv = body.querySelector('.openclaw-actions');
    if (!responseDiv || !actionsDiv) return;

    if (state.response.editMode) {
        cancelEdit();
        return;
    }

    state.response.editMode = true;

    const textToEdit = state.response.responseText || responseDiv.textContent;
    state.response.originalText = textToEdit;

    responseDiv.textContent = textToEdit;
    responseDiv.setAttribute('contenteditable', 'true');
    responseDiv.setAttribute('lang', 'en');
    responseDiv.spellcheck = false;
    responseDiv.style.outline = 'none';
    responseDiv.style.cursor = 'text';

    responseDiv.focus();

    actionsDiv.innerHTML = `
        <button class="oc-btn oc-btn-primary" onclick="saveEdit()">💾 Save</button>
        <button class="oc-btn oc-btn-secondary" onclick="cancelEdit()">✕ Cancel</button>
    `;
}

export function saveEdit() {
    const body = document.querySelector('.openclaw-body');
    if (!body) return;
    const responseDiv = body.querySelector('[data-response-content]');
    const actionsDiv = body.querySelector('.openclaw-actions');
    if (!responseDiv || !actionsDiv) return;

    const newText = responseDiv.textContent || '';

    state.response.responseText = newText;

    responseDiv.removeAttribute('contenteditable');
    responseDiv.textContent = newText;
    responseDiv.style.cursor = 'default';

    actionsDiv.innerHTML = renderOpenClawActions();

    state.response.editMode = false;
}

export function cancelEdit() {
    const body = document.querySelector('.openclaw-body');
    const responseDiv = body.querySelector('[data-response-content]');
    const actionsDiv = body.querySelector('.openclaw-actions');
    if (!body || !responseDiv || !actionsDiv) return;

    responseDiv.removeAttribute('contenteditable');
    responseDiv.textContent = state.response.originalText || state.response.responseText || '';
    responseDiv.style.cursor = 'default';

    actionsDiv.innerHTML = renderOpenClawActions();

    state.response.editMode = false;
}

export function renderOpenClawResponse(response, options = {}) {
    const bodySelector = typeof options.bodySelector === 'string' && options.bodySelector.trim()
        ? options.bodySelector
        : '.openclaw-body';
    const sourceElementId = typeof options.sourceElementId === 'string' && options.sourceElementId.trim()
        ? options.sourceElementId
        : 'openclawSource';

    const body = document.querySelector(bodySelector);
    if (!body) return;

    const attachmentState = getAttachmentState();
    attachmentState.hasAttachment = false;
    attachmentState.removed = false;
    attachmentState.fileName = null;
    attachmentState.context = sourceElementId;

    let responseText = response;
    let metadataAttachmentHtml = '';

    if (typeof response === 'object' && response !== null && response.email_response) {
        responseText = response.email_response;
        if (response.metadata_file) {
            metadataAttachmentHtml = renderMetadataAttachment(response.metadata_file);
            attachmentState.hasAttachment = true;
            attachmentState.fileName = response.metadata_file.file_name || response.metadata_file.filename || 'Metadata.json';
        }
        state.response.currentSources = response.sources || [];
        const sources = response.sources || [];
        if (sources.length > 0) {
            renderSourceIndicator(sources, sourceElementId);
        }
    } else {
        state.response.currentSources = [];
    }

    const text = String(responseText || '');
    state.response.responseText = text;

    let html = '<div data-response-content class="response-content"></div>';
    html += metadataAttachmentHtml;
    html += `<div class="openclaw-actions">${renderOpenClawActions()}</div>`;
    body.innerHTML = html;
    const responseDiv = body.querySelector('[data-response-content]');
    if (responseDiv) {
        responseDiv.textContent = text;
    }
    state.response.editMode = false;
}
