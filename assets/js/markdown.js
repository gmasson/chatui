/* Markdown seguro: cria nós DOM diretamente e nunca interpreta HTML da resposta. */
(function initializeMarkdown(global) {
    'use strict';

    const app = global.ChatUI;
    const { element } = app.utils;
    const inlinePattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|(?<!\*)\*[^*\n]+\*(?!\*)|(?<!_)_[^_\n]+_(?!_)|\[[^\]\n]+\]\([^\s)]+(?:\s+"[^"]*")?\)|https?:\/\/[^\s<>]+)/g;

    function appendInline(parent, source) {
        const text = String(source || '');
        let cursor = 0;
        inlinePattern.lastIndex = 0;

        for (const match of text.matchAll(inlinePattern)) {
            const token = match[0];
            const position = match.index || 0;
            if (position > cursor) parent.append(document.createTextNode(text.slice(cursor, position)));

            if (token.startsWith('`')) {
                parent.append(element('code', { text: token.slice(1, -1) }));
            } else if (token.startsWith('**') || token.startsWith('__')) {
                const strong = element('strong');
                appendInline(strong, token.slice(2, -2));
                parent.append(strong);
            } else if (token.startsWith('~~')) {
                parent.append(element('del', { text: token.slice(2, -2) }));
            } else if (token.startsWith('*') || token.startsWith('_')) {
                const emphasis = element('em');
                appendInline(emphasis, token.slice(1, -1));
                parent.append(emphasis);
            } else {
                const linked = token.startsWith('[') ? token.match(/^\[([^\]]+)\]\(([^\s)]+)(?:\s+"[^"]*")?\)$/) : null;
                const label = linked ? linked[1] : token;
                const href = linked ? linked[2] : token;

                try {
                    const target = new URL(href, global.location.href);
                    if (!['http:', 'https:', 'mailto:'].includes(target.protocol)) throw new Error('Protocolo não permitido');
                    parent.append(element('a', { href: target.href, target: '_blank', rel: 'noopener noreferrer nofollow', text: label }));
                } catch {
                    parent.append(document.createTextNode(token));
                }
            }

            cursor = position + token.length;
        }

        if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
    }

    function highlightCode(node, source) {
        const tokenPattern = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:function|return|const|let|var|if|else|for|while|class|new|async|await|import|export|from|def|return|True|False|None|public|private|protected|static|echo|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/g;
        let cursor = 0;

        for (const match of String(source).matchAll(tokenPattern)) {
            const value = match[0];
            const index = match.index || 0;
            if (index > cursor) node.append(document.createTextNode(source.slice(cursor, index)));
            const type = /^(\/\/|#|\/\*)/.test(value) ? 'comment' : /^['"`]/.test(value) ? 'string' : /^\d/.test(value) ? 'number' : 'keyword';
            node.append(element('span', { className: `token-${type}`, text: value }));
            cursor = index + value.length;
        }

        if (cursor < source.length) node.append(document.createTextNode(source.slice(cursor)));
    }

    function createCodeBlock(code, language) {
        const wrapper = element('div', { className: 'code-block' });
        const label = element('span', { text: language || 'texto' });
        const copy = element('button', { className: 'message-action', type: 'button', text: 'Copiar código', title: 'Copiar código' });
        copy.addEventListener('click', async () => {
            try {
                await app.utils.copy(code);
                copy.textContent = 'Copiado';
                global.setTimeout(() => { copy.textContent = 'Copiar código'; }, 1400);
            } catch (error) { app.ui && app.ui.toast(error.message, 'error'); }
        });

        const header = element('div', { className: 'code-block-header' }, label, copy);
        const content = element('code');
        highlightCode(content, code);
        wrapper.append(header, element('pre', {}, content));
        return wrapper;
    }

    function parseTable(lines, startIndex) {
        const headerCells = lines[startIndex].split('|').map(item => item.trim()).filter(Boolean);
        const separator = lines[startIndex + 1] || '';
        if (!headerCells.length || !/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(separator) && !/^\s*\|\s*:?-{3,}:?\s*\|\s*$/.test(separator)) return null;

        const table = element('table');
        const headRow = element('tr');
        headerCells.forEach(cell => { const node = element('th'); appendInline(node, cell); headRow.append(node); });
        table.append(element('thead', {}, headRow));
        const body = element('tbody');
        let cursor = startIndex + 2;

        while (cursor < lines.length && lines[cursor].includes('|') && lines[cursor].trim()) {
            const row = element('tr');
            const cells = lines[cursor].split('|').map(item => item.trim());
            if (cells[0] === '') cells.shift();
            if (cells[cells.length - 1] === '') cells.pop();
            headerCells.forEach((_, index) => { const cell = element('td'); appendInline(cell, cells[index] || ''); row.append(cell); });
            body.append(row);
            cursor += 1;
        }

        table.append(body);
        return { node: element('div', { className: 'table-wrapper' }, table), nextIndex: cursor };
    }

    function render(source) {
        const fragment = document.createDocumentFragment();
        const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
        let index = 0;

        while (index < lines.length) {
            const line = lines[index];

            if (!line.trim()) { index += 1; continue; }

            const fenced = line.match(/^\s*(`{3,}|~{3,})\s*([^\s`]*)/);
            if (fenced) {
                const fence = fenced[1];
                const code = [];
                index += 1;
                while (index < lines.length && !new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(lines[index])) code.push(lines[index++]);
                if (index < lines.length) index += 1;
                fragment.append(createCodeBlock(code.join('\n'), fenced[2]));
                continue;
            }

            const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
            if (heading) { const node = element(`h${heading[1].length}`); appendInline(node, heading[2]); fragment.append(node); index += 1; continue; }

            if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { fragment.append(element('hr')); index += 1; continue; }

            const table = index + 1 < lines.length && line.includes('|') ? parseTable(lines, index) : null;
            if (table) { fragment.append(table.node); index = table.nextIndex; continue; }

            const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
            const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
            if (ordered || unordered) {
                const list = element(ordered ? 'ol' : 'ul');
                const pattern = ordered ? /^\s*\d+[.)]\s+(.+)$/ : /^\s*[-*+]\s+(.+)$/;
                while (index < lines.length) {
                    const item = lines[index].match(pattern);
                    if (!item) break;
                    const node = element('li');
                    appendInline(node, item[1]);
                    list.append(node);
                    index += 1;
                }
                fragment.append(list);
                continue;
            }

            if (/^\s*>/.test(line)) {
                const quote = [];
                while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''));
                const node = element('blockquote');
                node.append(render(quote.join('\n')));
                fragment.append(node);
                continue;
            }

            const paragraph = [];
            while (index < lines.length && lines[index].trim() && !/^\s*(?:#{1,6}\s|`{3,}|~{3,}|>|[-*+]\s|\d+[.)]\s)/.test(lines[index])) {
                if (paragraph.length && lines[index].includes('|') && parseTable(lines, index)) break;
                paragraph.push(lines[index++]);
            }

            if (!paragraph.length) paragraph.push(lines[index++]);
            const node = element('p');
            paragraph.forEach((part, partIndex) => {
                if (partIndex) node.append(element('br'));
                appendInline(node, part);
            });
            fragment.append(node);
        }

        return fragment;
    }

    app.markdown = Object.freeze({ render, appendInline, createCodeBlock });
})(window);
