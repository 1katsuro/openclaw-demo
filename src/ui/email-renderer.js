// src/ui/email-renderer.js — Email list items, content rendering, navigation

import { escapeHtml, sanitizeClassName, getInitialsFromName } from './dom-helpers.js';
import { renderReplyActionBar, renderProcessingBanner, renderSourceIndicatorContainer, renderTypingIndicator, renderResponseContainer } from './templates.js';
import { budgetRejectionEmail, travelPolicyEmail } from '../data/emails.js';

export function updateMailboxCounts() {
    const totalMessages = document.querySelectorAll('.email-list .email-item').length;
    const unreadMessages = document.querySelectorAll('.email-list .email-item.unread').length;

    const inboxCountBadge = document.getElementById('inboxCountBadge');
    if (inboxCountBadge) {
        inboxCountBadge.textContent = String(totalMessages);
    }

    const emailListCount = document.getElementById('emailListCount');
    if (emailListCount) {
        emailListCount.textContent = `${totalMessages} Messages`;
    }

    const statusMailboxCount = document.getElementById('statusMailboxCount');
    if (statusMailboxCount) {
        statusMailboxCount.textContent = `${totalMessages} Messages · ${unreadMessages} unread`;
    }
}

export function createIncomingEmailListItem(email) {
    const item = document.createElement('div');
    item.className = 'email-item unread';
    item.id = `emailItem-${email.id}`;
    item.dataset.generated = 'true';
    item.innerHTML = `
        <div class="email-item-sender">${escapeHtml(email.fromName)} <span class="email-item-time">${escapeHtml(email.listDate)}</span></div>
        <div class="email-item-subject">${escapeHtml(email.subject)}</div>
        <div class="email-item-preview">${escapeHtml(email.preview)}</div>
    `;
    item.addEventListener('click', () => showEmail(email.id));
    return item;
}

export function createIncomingEmailContent(email) {
    const tagLabel = email.tagLabel || '✅ Approved';
    const tagClass = sanitizeClassName(email.tagClass, 'policy-tag');
    const avatarClass = sanitizeClassName(email.avatarClass, 'avatar-mk');
    const avatarText = String(email.avatarText || getInitialsFromName(email.fromName)).slice(0, 2).toUpperCase();

    let openClawChrome = '';
    if (email.includeOpenClawChrome) {
        openClawChrome = renderProcessingBanner() + renderSourceIndicatorContainer() + renderTypingIndicator() + renderResponseContainer();
    }

    const content = document.createElement('div');
    content.className = 'email-view-content';
    content.id = `email-${email.id}`;
    content.dataset.generated = 'true';
    content.innerHTML = `
        <div class="email-header">
            <div class="email-subject">
                <span class="${tagClass}">${escapeHtml(tagLabel)}</span><br>
                ${escapeHtml(email.subject)}
            </div>
            <div class="email-meta">
                <div class="email-avatar ${avatarClass}">${escapeHtml(avatarText)}</div>
                <div class="email-meta-info">
                    <div class="email-from">${escapeHtml(email.fromName)} <span class="email-from-address">‹${escapeHtml(email.fromEmail)}›</span></div>
                    <div class="email-to">To: ${escapeHtml(email.to)}</div>
                </div>
                <div class="email-date">${escapeHtml(email.headerDate)}</div>
            </div>
        </div>
        <div class="email-body">${email.bodyHtml}${openClawChrome}</div>
        ${email.includeReplyBar ? renderReplyActionBar(email.replyMode) : ''}
    `;
    return content;
}

export function insertIncomingEmail(email) {
    const existingItem = document.getElementById(`emailItem-${email.id}`);
    const existingContent = document.getElementById(`email-${email.id}`);

    if (!existingItem) {
        const emailList = document.querySelector('.email-list');
        const listHeader = emailList ? emailList.querySelector('.email-list-header') : null;
        if (emailList && listHeader) {
            emailList.insertBefore(createIncomingEmailListItem(email), listHeader.nextSibling);
        }
    }

    if (!existingContent) {
        const emailView = document.getElementById('emailView');
        if (emailView) {
            emailView.insertBefore(createIncomingEmailContent(email), emailView.firstChild);
        }
    }

    updateMailboxCounts();
    return !existingItem;
}

export function showEmail(emailId) {
    document.querySelectorAll('.email-item').forEach((i) => i.classList.remove('active'));
    const item = document.getElementById('emailItem-' + emailId);
    if (item) {
        item.classList.add('active');
        if (item.classList.contains('unread')) {
            item.classList.remove('unread');
            updateMailboxCounts();
        }
    }
    document.querySelectorAll('.email-view-content').forEach((c) => c.classList.remove('active'));
    const content = document.getElementById('email-' + emailId);
    if (content) content.classList.add('active');
    document.getElementById('emailView').scrollTo({ top: 0, behavior: 'smooth' });
}

export function removeGeneratedDemoEmails() {
    document.querySelectorAll('[data-generated="true"]').forEach((node) => node.remove());
    updateMailboxCounts();
}

export function renderInitialEmails() {
    if (typeof budgetRejectionEmail !== 'undefined') {
        const rejectionListItem = document.getElementById('emailItem-rejection');
        if (rejectionListItem) {
            rejectionListItem.innerHTML = `
                <div class="email-item-sender">${escapeHtml(budgetRejectionEmail.fromName)} <span class="email-item-time">${escapeHtml(budgetRejectionEmail.listDate)}</span></div>
                <div class="email-item-subject">${escapeHtml(budgetRejectionEmail.subject)}</div>
                <div class="email-item-preview">${escapeHtml(budgetRejectionEmail.preview)}</div>
            `;
        }

        const rejectionContent = createIncomingEmailContent(budgetRejectionEmail);
        rejectionContent.classList.add('active');
        delete rejectionContent.dataset.generated;
        const emailView = document.getElementById('emailView');
        if (emailView) emailView.appendChild(rejectionContent);
    }

    if (typeof travelPolicyEmail !== 'undefined') {
        const policyListItem = document.getElementById('emailItem-policy');
        if (policyListItem) {
            policyListItem.innerHTML = `
                <div class="email-item-sender">${escapeHtml(travelPolicyEmail.fromName)} <span class="email-item-time">${escapeHtml(travelPolicyEmail.listDate)}</span></div>
                <div class="email-item-subject">${escapeHtml(travelPolicyEmail.subject)}</div>
                <div class="email-item-preview">${escapeHtml(travelPolicyEmail.preview)}</div>
            `;
        }

        const policyContent = createIncomingEmailContent(travelPolicyEmail);
        delete policyContent.dataset.generated;
        const emailView = document.getElementById('emailView');
        if (emailView) emailView.appendChild(policyContent);
    }

    updateMailboxCounts();
}
