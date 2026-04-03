// src/ui/intel-panel.js — Intelligence panel rendering

import { state } from '../state.js';
import { escapeHtml } from './dom-helpers.js';

export function toggleIntelPanel() {
    const panel = document.getElementById('intelPanel');
    state.ui.intelPanelOpen = !state.ui.intelPanelOpen;
    panel.classList.toggle('visible', state.ui.intelPanelOpen);
}

export function renderSourceIndicator(sources, targetElementId = 'openclawSource') {
    const openclawSource = document.getElementById(targetElementId);
    if (!openclawSource || !sources || sources.length === 0) return;

    let html = '🦀 <strong>Sources:</strong>&nbsp;';

    sources.forEach((source, index) => {
        if (index > 0) html += '&nbsp;·&nbsp;';
        const shortName = source.source_short || source.source || `Source ${index + 1}`;
        const tooltip = source.purpose || source.info || shortName;
        html += `<a title="${escapeHtml(tooltip)}" onclick="toggleIntelPanel()">${escapeHtml(shortName)}</a>`;
    });

    html += `<span class="source-details-link" onclick="toggleIntelPanel()">Details →</span>`;

    openclawSource.innerHTML = html;
    renderSourcesInIntelPanel(sources);
}

export function renderSourcesInIntelPanel(sources) {
    if (!sources || sources.length === 0) return;

    const intelPanelBody = document.querySelector('.intel-panel-body');
    if (!intelPanelBody) return;

    let ocSourcesSection = document.getElementById('sourceOpenClaw');
    if (!ocSourcesSection) {
        const firstSection = intelPanelBody.querySelector('.source-section');
        ocSourcesSection = document.createElement('div');
        ocSourcesSection.id = 'sourceOpenClaw';
        ocSourcesSection.className = 'source-section visible';
        if (firstSection) {
            intelPanelBody.insertBefore(ocSourcesSection, firstSection);
        } else {
            intelPanelBody.insertBefore(ocSourcesSection, intelPanelBody.firstChild);
        }
    }

    let html = `
        <div class="source-section-header">
            <div class="source-app-icon source-app-icon--openclaw">🦀</div>
            <div class="source-app-info">
                <div class="source-app-name">OpenClaw Sources</div>
                <div class="source-app-desc">Data sources used for this response</div>
            </div>
            <span class="source-status">✓</span>
        </div>
        <div class="source-section-body">
    `;

    sources.forEach((src, index) => {
        const sourceTitle = src.source || src.source_short || `Source ${index + 1}`;
        const purpose = src.purpose || 'No purpose specified';
        const info = src.info || src.details || src.summary || '';

        html += `
            <div class="intel-source-item">
                <div class="intel-source-short">${escapeHtml(src.source_short || `Source ${index + 1}`)}</div>
                <div class="intel-source-title">${escapeHtml(sourceTitle)}</div>
                <div class="intel-source-purpose"><strong>Purpose:</strong> ${escapeHtml(purpose)}</div>
                ${info ? `<div class="intel-source-info"><strong>Info:</strong> ${escapeHtml(info)}</div>` : ''}
            </div>
        `;
    });

    html += '</div>';

    ocSourcesSection.innerHTML = html;
    ocSourcesSection.classList.add('visible');
}
