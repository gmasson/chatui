/* Utilitários seguros de DOM, arquivos, tempo e identificadores. */
(function initializeUtilities(global) {
    'use strict';

    const app = global.ChatUI;

    function createId(prefix) {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') {
            return `${prefix || 'id'}-${global.crypto.randomUUID()}`;
        }

        const bytes = new Uint8Array(16);
        if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
            global.crypto.getRandomValues(bytes);
        } else {
            for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
        }

        return `${prefix || 'id'}-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
    }

    function element(tagName, attributes, ...children) {
        const node = document.createElement(tagName);

        Object.entries(attributes || {}).forEach(([name, value]) => {
            if (value === undefined || value === null || value === false) return;
            if (name === 'className') node.className = String(value);
            else if (name === 'text') node.textContent = String(value);
            else if (name === 'dataset') Object.entries(value).forEach(([key, item]) => { node.dataset[key] = String(item); });
            else if (name === 'checked' || name === 'selected' || name === 'disabled' || name === 'hidden') node[name] = Boolean(value);
            else if (name === 'value') node.value = String(value);
            else if (name === 'title') node.title = String(value);
            else node.setAttribute(name, value === true ? '' : String(value));
        });

        children.flat(Infinity).forEach(child => {
            if (child === null || child === undefined || child === false) return;
            node.append(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
        });

        return node;
    }

    function clear(node) {
        node.replaceChildren();
        return node;
    }

    function download(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = element('a', { href: url, download: filename });
        document.body.append(link);
        link.click();
        link.remove();
        global.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function normalizeText(value) {
        return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function slug(value) {
        return normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'conversa';
    }

    function formatTime(timestamp) {
        try { return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp)); }
        catch { return ''; }
    }

    function relativeGroup(timestamp) {
        const date = new Date(timestamp);
        const today = new Date();
        const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const difference = Math.round((now - day) / 86400000);
        if (difference <= 0) return 'Hoje';
        if (difference === 1) return 'Ontem';
        if (difference < 7) return 'Últimos 7 dias';
        if (difference < 30) return 'Últimos 30 dias';
        return 'Anteriores';
    }

    function formatBytes(bytes) {
        if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    }

    function estimateTokens(text) {
        return Math.max(1, Math.ceil(String(text || '').length / 4));
    }

    async function copy(text) {
        if (navigator.clipboard && global.isSecureContext) {
            await navigator.clipboard.writeText(String(text));
            return;
        }

        const input = element('textarea', { className: 'visually-hidden', 'aria-hidden': 'true' });
        input.value = String(text);
        document.body.append(input);
        input.select();
        const copied = document.execCommand('copy');
        input.remove();
        if (!copied) throw new Error('Não foi possível copiar automaticamente.');
    }

    function safeJsonParse(value, fallback) {
        try { return JSON.parse(value); }
        catch { return fallback; }
    }

    function clamp(value, min, max, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
    }

    function debounce(callback, delay) {
        let timer;
        return function debounced(...args) {
            global.clearTimeout(timer);
            timer = global.setTimeout(() => callback.apply(this, args), delay);
        };
    }

    function parseModelSelection(value) {
        const divider = String(value || '').indexOf('::');
        return divider === -1 ? null : { profileId: value.slice(0, divider), model: value.slice(divider + 2) };
    }

    function makeModelSelection(profileId, model) {
        return `${profileId}::${model}`;
    }

    function validateUrl(value, allowHttp) {
        try {
            const parsed = new URL(value);
            return parsed.protocol === 'https:' || (allowHttp !== false && parsed.protocol === 'http:');
        } catch { return false; }
    }

    function messageText(message) {
        if (typeof message.content === 'string') return message.content;
        if (Array.isArray(message.content)) return message.content.filter(item => item.type === 'text').map(item => item.text).join('\n');
        return '';
    }

    function getFocusable(container) {
        return Array.from(container.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
    }

    app.utils = Object.freeze({ createId, element, clear, download, normalizeText, slug, formatTime, relativeGroup, formatBytes, estimateTokens, copy, safeJsonParse, clamp, debounce, parseModelSelection, makeModelSelection, validateUrl, messageText, getFocusable });
})(window);
