// src/api/chat.js — Chat API calls and response parsing

import { sendRpc, waitForChatRunFinal, cancelPendingChatRunWait } from './connection.js';
import { systemPromptReply } from '../data/prompts.js';
import { hardcodedOpenClawResponse } from '../data/fallback-responses.js';

export async function callOpenClaw(messages, options = {}) {
    const sessionId = String(options.sessionId || 'default').trim() || 'default';
    const sessionKey = `web:${sessionId}`;
    const runId = crypto.randomUUID();

    const normalizedMessages = Array.isArray(messages) ? messages : [];
    const prompt = normalizedMessages
        .map((msg) => {
            const role = String(msg?.role || 'user').toUpperCase();
            const content = typeof msg?.content === 'string' ? msg.content : JSON.stringify(msg?.content ?? '');
            return `${role}:\n${content}`;
        })
        .join('\n\n')
        .trim();

    if (!prompt) {
        throw new Error('Empty message: messages must contain at least one entry.');
    }

    const timeoutMs = Number.isFinite(options.timeoutMs) ? Number(options.timeoutMs) : 60000;
    const waitPromise = waitForChatRunFinal(runId, sessionKey, timeoutMs + 5000);

    let start;
    try {
        start = await sendRpc('chat.send', {
            sessionKey,
            message: prompt,
            idempotencyKey: runId,
            timeoutMs,
            thinking: typeof options.thinking === 'string' ? options.thinking : undefined,
        });
    } catch (err) {
        cancelPendingChatRunWait(runId, `chat.send failed: ${err?.message || err}`);
        throw err;
    }

    if (!start || (start.status !== 'started' && start.status !== 'in_flight' && start.status !== 'ok')) {
        throw new Error(`chat.send was not started: ${JSON.stringify(start)}`);
    }

    return await waitPromise;
}

function extractJsonFromMarkdown(text) {
    if (!text || typeof text !== 'string') return null;
    const jsonMatch = text.match(/```json\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
        return jsonMatch[1].trim();
    }
    return text.trim();
}

function tryParseStructuredResponse(text) {
    if (!text) return null;
    try {
        const jsonText = extractJsonFromMarkdown(String(text));
        const parsed = JSON.parse(jsonText);
        if (parsed && parsed.sources && parsed.email_response) {
            return parsed;
        }
    } catch {
        // Not valid JSON
    }
    return null;
}

function extractTextFromResult(result) {
    if (result?.choices?.[0]?.message?.content) {
        return String(result.choices[0].message.content).trim();
    }
    if (result?.message?.content) {
        if (Array.isArray(result.message.content)) {
            const textPart = result.message.content.find((p) => p && p.type === 'text');
            return String(textPart?.text || '').trim();
        }
        return String(result.message.content).trim();
    }
    if (result?.content !== undefined) {
        return String(result.content).trim();
    }
    if (typeof result === 'string') {
        return result.trim();
    }
    return null;
}

export async function generateReply(emailContent, contextEmail, options = {}) {
    const systemPrompt = typeof options.systemPrompt === 'string' && options.systemPrompt.trim()
        ? options.systemPrompt
        : systemPromptReply;
    const fallbackResponse = options.fallbackResponse !== undefined
        ? options.fallbackResponse
        : hardcodedOpenClawResponse;

    const hasContextEmail = !!(contextEmail && typeof contextEmail === 'object');
    const contextBlock = hasContextEmail
        ? `

=== CONTEXT EMAIL ===
Type: ${contextEmail.type}
From: ${contextEmail.from}
Subject: ${contextEmail.subject}
Date: ${contextEmail.date}

${contextEmail.body}
`
        : '';

    const userMessage = `
Generate a response to the following email.${hasContextEmail ? ' Use the second email as context.' : ''}

=== EMAIL (being replied to) ===
From: ${emailContent.from}
To: ${emailContent.to}
Subject: ${emailContent.subject}
Date: ${emailContent.date}

${emailContent.body}
${contextBlock}`;

    let result;
    try {
        result = await callOpenClaw([
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage },
        ], {
            temperature: 0.4,
            max_tokens: 2000,
        });
    } catch (error) {
        console.warn('[OpenClaw] API/WS error, using hardcoded fallback response:', error);
        return fallbackResponse;
    }

    // Direct structured response
    if (typeof result === 'object' && result !== null && result.sources && result.email_response) {
        return result;
    }

    // Extract text from various response envelope formats
    const text = extractTextFromResult(result);
    if (text) {
        const structured = tryParseStructuredResponse(text);
        if (structured) return structured;
        return text;
    }

    if (result == null) {
        return fallbackResponse;
    }

    const raw = JSON.stringify(result);
    return raw && raw !== '{}' ? raw : fallbackResponse;
}
