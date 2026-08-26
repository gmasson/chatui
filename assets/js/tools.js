/* Ferramentas determinísticas executadas exclusivamente no navegador. */
(function initializeTools(global) {
    'use strict';

    const app = global.ChatUI;
    const { element, clear, clamp, normalizeText } = app.utils;
    let selectedToolId = 'calculate';
    let lastResult = '';

    function evaluateExpression(expression) {
        const input = String(expression || '').replace(/\s+/g, '');
        if (!input || input.length > 500 || !/^[\d.+\-*/%^()]+$/.test(input)) throw new Error('Use apenas números, parênteses e os operadores + - * / % ^.');
        const tokens = input.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/%^]/g) || [];
        if (tokens.join('') !== input) throw new Error('Expressão inválida.');
        let cursor = 0;

        function expressionRule(minimum) {
            let current = tokens[cursor++];
            let left;

            if (current === '+' || current === '-') {
                left = expressionRule(40);
                if (current === '-') left *= -1;
            } else if (current === '(') {
                left = expressionRule(0);
                if (tokens[cursor++] !== ')') throw new Error('Parênteses não correspondem.');
            } else if (current && /^\d|^\./.test(current)) {
                left = Number(current);
            } else throw new Error('Expressão incompleta ou inválida.');

            while (cursor < tokens.length) {
                const operator = tokens[cursor];
                const power = { '+': 10, '-': 10, '*': 20, '/': 20, '%': 20, '^': 30 }[operator];
                if (power === undefined || power < minimum) break;
                cursor += 1;
                const right = expressionRule(operator === '^' ? power : power + 1);
                if ((operator === '/' || operator === '%') && right === 0) throw new Error('Divisão por zero.');
                if (operator === '+') left += right;
                if (operator === '-') left -= right;
                if (operator === '*') left *= right;
                if (operator === '/') left /= right;
                if (operator === '%') left %= right;
                if (operator === '^') left **= right;
                if (!Number.isFinite(left)) throw new Error('O resultado ultrapassa o limite numérico.');
            }

            return left;
        }

        const result = expressionRule(0);
        if (cursor !== tokens.length) throw new Error('Expressão inválida.');
        return String(Number(result.toPrecision(14)));
    }

    function encodeBase64(value) {
        const bytes = new TextEncoder().encode(String(value));
        let binary = '';
        for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
        return global.btoa(binary);
    }

    function decodeBase64(value) {
        const normalized = String(value).trim();
        if (!/^(?:[A-Za-z\d+/]{4})*(?:[A-Za-z\d+/]{2}==|[A-Za-z\d+/]{3}=)?$/.test(normalized)) throw new Error('O conteúdo não é Base64 válido.');
        let binary;
        try { binary = global.atob(normalized); }
        catch { throw new Error('O conteúdo não é Base64 válido.'); }
        return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, item => item.charCodeAt(0)));
    }

    function secureBytes(size) {
        if (!global.crypto || typeof global.crypto.getRandomValues !== 'function') throw new Error('Este navegador não fornece geração aleatória segura.');
        return global.crypto.getRandomValues(new Uint8Array(size));
    }

    function uniformRandom(maximum) {
        if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > 0xffffffff) throw new Error('Intervalo aleatório inválido.');
        const limit = Math.floor(0x100000000 / maximum) * maximum;
        let candidate;
        do {
            const bytes = secureBytes(4);
            candidate = (((bytes[0] * 256 + bytes[1]) * 256 + bytes[2]) * 256 + bytes[3]);
        } while (candidate >= limit);
        return candidate % maximum;
    }

    function makeUuid() {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
        const bytes = secureBytes(16);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    async function sha256(value) {
        const bytes = new TextEncoder().encode(String(value));
        if (global.crypto && global.crypto.subtle) {
            const hash = await global.crypto.subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
        }

        // Fallback puro para origens HTTP sem Web Crypto SubtleCrypto.
        const constants = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
        const hash = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
        const padded = new Uint8Array(paddedLength);
        padded.set(bytes);
        padded[bytes.length] = 0x80;
        const bitLength = bytes.length * 8;
        const view = new DataView(padded.buffer);
        view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
        view.setUint32(paddedLength - 4, bitLength >>> 0, false);
        const rotate = (number, shift) => (number >>> shift) | (number << (32 - shift));

        for (let offset = 0; offset < paddedLength; offset += 64) {
            const schedule = new Uint32Array(64);
            for (let index = 0; index < 16; index += 1) schedule[index] = view.getUint32(offset + index * 4, false);
            for (let index = 16; index < 64; index += 1) {
                const first = rotate(schedule[index - 15], 7) ^ rotate(schedule[index - 15], 18) ^ (schedule[index - 15] >>> 3);
                const second = rotate(schedule[index - 2], 17) ^ rotate(schedule[index - 2], 19) ^ (schedule[index - 2] >>> 10);
                schedule[index] = (schedule[index - 16] + first + schedule[index - 7] + second) >>> 0;
            }

            let [a,b,c,d,e,f,g,h] = hash;
            for (let index = 0; index < 64; index += 1) {
                const sigma1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
                const choose = (e & f) ^ (~e & g);
                const temp1 = (h + sigma1 + choose + constants[index] + schedule[index]) >>> 0;
                const sigma0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
                const majority = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (sigma0 + majority) >>> 0;
                h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }
            [a,b,c,d,e,f,g,h].forEach((valuePart, index) => { hash[index] = (hash[index] + valuePart) >>> 0; });
        }

        return hash.map(number => number.toString(16).padStart(8, '0')).join('');
    }

    function generatePassword(length, symbols) {
        const size = clamp(length, 8, 128, 20);
        const groups = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
        if (symbols !== false) groups.push('!@#$%&*+-_=?');
        const all = groups.join('');
        const chars = groups.map(group => group[uniformRandom(group.length)]);
        while (chars.length < size) chars.push(all[uniformRandom(all.length)]);
        for (let index = chars.length - 1; index > 0; index -= 1) {
            const other = uniformRandom(index + 1);
            [chars[index], chars[other]] = [chars[other], chars[index]];
        }
        return chars.join('');
    }

    function colorConvert(input) {
        const value = String(input || '').trim();
        let red, green, blue;
        const hex = value.match(/^#?([a-f\d]{3}|[a-f\d]{6})$/i);
        const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/i);
        if (hex) {
            const normalized = hex[1].length === 3 ? hex[1].split('').map(char => char + char).join('') : hex[1];
            red = parseInt(normalized.slice(0, 2), 16); green = parseInt(normalized.slice(2, 4), 16); blue = parseInt(normalized.slice(4, 6), 16);
        } else if (rgb && [rgb[1], rgb[2], rgb[3]].every(part => Number(part) <= 255)) {
            [red, green, blue] = rgb.slice(1, 4).map(Number);
        } else throw new Error('Informe uma cor HEX (#8b7cf8) ou RGB (rgb(139, 124, 248)).');

        const fraction = [red, green, blue].map(part => part / 255);
        const max = Math.max(...fraction), min = Math.min(...fraction), delta = max - min;
        let hue = 0;
        if (delta) hue = max === fraction[0] ? ((fraction[1] - fraction[2]) / delta) % 6 : max === fraction[1] ? (fraction[2] - fraction[0]) / delta + 2 : (fraction[0] - fraction[1]) / delta + 4;
        hue = Math.round((hue * 60 + 360) % 360);
        const lightness = (max + min) / 2;
        const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
        return `HEX: #${[red, green, blue].map(part => part.toString(16).padStart(2, '0')).join('')}\nRGB: rgb(${red}, ${green}, ${blue})\nHSL: hsl(${hue}, ${Math.round(saturation * 100)}%, ${Math.round(lightness * 100)}%)`;
    }

    function safeRegex(pattern, flags) {
        const source = String(pattern || '');
        if (!source || source.length > 180) throw new Error('O padrão deve ter de 1 a 180 caracteres.');
        if (/(?:\([^)]*[+*][^)]*\)[+*{])|(?:\.\*[+*])/.test(source)) throw new Error('O padrão contém repetições aninhadas potencialmente inseguras.');
        const normalizedFlags = [...new Set(String(flags || 'g').replace(/[^gimsuy]/g, '').split(''))].join('');
        return new RegExp(source, normalizedFlags.includes('g') ? normalizedFlags : `${normalizedFlags}g`);
    }

    function lineDiff(left, right) {
        const before = String(left || '').split('\n');
        const after = String(right || '').split('\n');
        if (before.length > 150 || after.length > 150) throw new Error('Compare no máximo 150 linhas por texto.');
        const matrix = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));
        for (let first = before.length - 1; first >= 0; first -= 1) for (let second = after.length - 1; second >= 0; second -= 1) matrix[first][second] = before[first] === after[second] ? matrix[first + 1][second + 1] + 1 : Math.max(matrix[first + 1][second], matrix[first][second + 1]);
        const result = [];
        let first = 0, second = 0;
        while (first < before.length || second < after.length) {
            if (first < before.length && second < after.length && before[first] === after[second]) { result.push(`  ${before[first++]}`); second += 1; }
            else if (second < after.length && (first >= before.length || matrix[first][second + 1] > matrix[first + 1][second])) result.push(`+ ${after[second++]}`);
            else result.push(`- ${before[first++]}`);
        }
        return result.join('\n');
    }

    const registry = [
        { id: 'calculate', name: 'Calculadora', description: 'Resolve expressões sem utilizar eval.', ai: true, fields: [{ key: 'expression', label: 'Expressão', placeholder: '(120 + 35) * 1.08', required: true }], execute: ({ expression }) => evaluateExpression(expression) },
        { id: 'datetime', name: 'Data e hora', description: 'Mostra a data e a hora atuais.', ai: true, fields: [{ key: 'timezone', label: 'Fuso horário IANA', placeholder: 'America/Sao_Paulo' }], execute: ({ timezone }) => { const now = new Date(); const options = { dateStyle: 'full', timeStyle: 'long' }; if (timezone) options.timeZone = timezone; return `${new Intl.DateTimeFormat('pt-BR', options).format(now)}\nISO: ${now.toISOString()}\nUnix: ${Math.floor(now.getTime() / 1000)}`; } },
        { id: 'timestamp', name: 'Converter timestamp', description: 'Converte datas ISO e timestamps Unix.', ai: true, fields: [{ key: 'value', label: 'Data ou timestamp', placeholder: '1724500000 ou 2026-08-24', required: true }], execute: ({ value }) => { const input = String(value).trim(); const date = /^-?\d+$/.test(input) ? new Date(Number(input) * (input.replace('-', '').length <= 10 ? 1000 : 1)) : new Date(input); if (Number.isNaN(date.getTime())) throw new Error('Data ou timestamp inválido.'); return `ISO: ${date.toISOString()}\nUnix (s): ${Math.floor(date.getTime() / 1000)}\nUnix (ms): ${date.getTime()}\nLocal: ${date.toLocaleString('pt-BR')}`; } },
        { id: 'uuid', name: 'Gerar UUID', description: 'Cria um identificador UUID v4.', ai: true, fields: [], execute: () => makeUuid() },
        { id: 'random_number', name: 'Número aleatório', description: 'Gera um número com aleatoriedade criptográfica.', ai: true, fields: [{ key: 'min', label: 'Mínimo', type: 'number', value: '1' }, { key: 'max', label: 'Máximo', type: 'number', value: '100' }], execute: ({ min, max }) => { const lower = Number(min), upper = Number(max); if (!Number.isSafeInteger(lower) || !Number.isSafeInteger(upper) || upper < lower || upper - lower > 0xfffffffe) throw new Error('Intervalo inválido.'); return String(lower + uniformRandom(upper - lower + 1)); } },
        { id: 'password', name: 'Gerar senha segura', description: 'Cria uma senha com caracteres aleatórios seguros.', ai: false, fields: [{ key: 'length', label: 'Comprimento', type: 'number', value: '20' }, { key: 'symbols', label: 'Incluir símbolos', type: 'checkbox', value: true }], execute: ({ length, symbols }) => generatePassword(length, symbols) },
        { id: 'sha256', name: 'Hash SHA-256', description: 'Calcula o hash SHA-256 de um texto.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => sha256(text) },
        { id: 'json_format', name: 'Formatar JSON', description: 'Valida e organiza dados JSON.', ai: true, fields: [{ key: 'text', label: 'JSON', type: 'textarea', placeholder: '{"nome":"ChatUI"}', required: true }], execute: ({ text }) => { try { return JSON.stringify(JSON.parse(text), null, 2); } catch (error) { throw new Error(`JSON inválido: ${error.message}`); } } },
        { id: 'base64_encode', name: 'Codificar Base64', description: 'Codifica texto UTF-8 em Base64.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => encodeBase64(text) },
        { id: 'base64_decode', name: 'Decodificar Base64', description: 'Decodifica Base64 para texto UTF-8.', ai: true, fields: [{ key: 'text', label: 'Base64', type: 'textarea', required: true }], execute: ({ text }) => decodeBase64(text) },
        { id: 'url_encode', name: 'Codificar URL', description: 'Codifica componentes de uma URL.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => encodeURIComponent(text) },
        { id: 'url_decode', name: 'Decodificar URL', description: 'Decodifica componentes de uma URL.', ai: true, fields: [{ key: 'text', label: 'Texto codificado', type: 'textarea', required: true }], execute: ({ text }) => { try { return decodeURIComponent(text.replace(/\+/g, ' ')); } catch { throw new Error('Codificação de URL inválida.'); } } },
        { id: 'text_stats', name: 'Estatísticas de texto', description: 'Conta palavras, caracteres, linhas e tokens estimados.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => { const value = String(text); const words = value.trim() ? value.trim().split(/\s+/).length : 0; return `Caracteres: ${value.length}\nCaracteres sem espaços: ${value.replace(/\s/g, '').length}\nPalavras: ${words}\nLinhas: ${value.split('\n').length}\nTokens estimados: ~${app.utils.estimateTokens(value)}`; } },
        { id: 'slugify', name: 'Criar slug', description: 'Converte textos em identificadores de URL.', ai: true, fields: [{ key: 'text', label: 'Texto', required: true }], execute: ({ text }) => app.utils.slug(text) },
        { id: 'sort_lines', name: 'Ordenar linhas', description: 'Ordena linhas alfabeticamente.', ai: false, fields: [{ key: 'text', label: 'Linhas', type: 'textarea', required: true }], execute: ({ text }) => String(text).split('\n').sort((first, second) => first.localeCompare(second, 'pt-BR', { numeric: true, sensitivity: 'base' })).join('\n') },
        { id: 'unique_lines', name: 'Remover duplicatas', description: 'Preserva a primeira ocorrência de cada linha.', ai: false, fields: [{ key: 'text', label: 'Linhas', type: 'textarea', required: true }], execute: ({ text }) => [...new Set(String(text).split('\n'))].join('\n') },
        { id: 'extract_emails', name: 'Extrair e-mails', description: 'Localiza endereços de e-mail em um texto.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => [...new Set(String(text).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])].join('\n') || 'Nenhum e-mail encontrado.' },
        { id: 'extract_urls', name: 'Extrair links', description: 'Localiza links HTTP e HTTPS em um texto.', ai: true, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ text }) => [...new Set(String(text).match(/https?:\/\/[^\s<>"')\]]+/gi) || [])].join('\n') || 'Nenhum link encontrado.' },
        { id: 'color_convert', name: 'Converter cores', description: 'Converte entre HEX, RGB e HSL.', ai: true, fields: [{ key: 'color', label: 'Cor HEX ou RGB', placeholder: '#8b7cf8', required: true }], execute: ({ color }) => colorConvert(color) },
        { id: 'case_convert', name: 'Alterar capitalização', description: 'Converte para maiúsculas, minúsculas ou título.', ai: false, fields: [{ key: 'text', label: 'Texto', type: 'textarea', required: true }, { key: 'mode', label: 'Formato', type: 'select', options: [['upper', 'MAIÚSCULAS'], ['lower', 'minúsculas'], ['title', 'Título'], ['sentence', 'Frase']] }], execute: ({ text, mode }) => mode === 'upper' ? text.toLocaleUpperCase('pt-BR') : mode === 'lower' ? text.toLocaleLowerCase('pt-BR') : mode === 'title' ? text.toLocaleLowerCase('pt-BR').replace(/(^|\s)\S/g, match => match.toLocaleUpperCase('pt-BR')) : text.toLocaleLowerCase('pt-BR').replace(/(^\s*\p{L}|[.!?]\s*\p{L})/gu, match => match.toLocaleUpperCase('pt-BR')) },
        { id: 'regex_match', name: 'Testar expressão regular', description: 'Lista correspondências de padrões seguros.', ai: false, fields: [{ key: 'pattern', label: 'Padrão', placeholder: '\\b[A-Z]+\\b', required: true }, { key: 'flags', label: 'Flags', value: 'gi' }, { key: 'text', label: 'Texto', type: 'textarea', required: true }], execute: ({ pattern, flags, text }) => { if (String(text).length > 10000) throw new Error('O texto deve ter no máximo 10.000 caracteres.'); const matches = [...String(text).matchAll(safeRegex(pattern, flags))].slice(0, 200); return matches.length ? matches.map((match, index) => `${index + 1}. ${match[0]} (posição ${match.index})`).join('\n') : 'Nenhuma correspondência.'; } },
        { id: 'text_diff', name: 'Comparar textos', description: 'Mostra diferenças linha por linha.', ai: false, fields: [{ key: 'before', label: 'Texto original', type: 'textarea' }, { key: 'after', label: 'Texto alterado', type: 'textarea' }], execute: ({ before, after }) => lineDiff(before, after) },
        { id: 'create_folder', name: 'Criar pasta no projeto', description: 'Cria uma pasta relativa dentro do workspace da conversa atual.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Caminho relativo', placeholder: 'assets/css', required: true }], execute: ({ path }, context) => { const entry = app.workspace.createFolder(path, context.conversationId); return { path: entry.path, type: 'folder', action: 'created' }; } },
        { id: 'write_file', name: 'Criar ou sobrescrever arquivo', description: 'Cria um arquivo real no workspace da conversa. Cria pastas intermediárias e preserva versões anteriores.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Caminho relativo', placeholder: 'assets/css/styles.css', required: true }, { key: 'content', label: 'Conteúdo completo', type: 'textarea' }], execute: ({ path, content }, context) => { const result = app.workspace.writeFile(path, content, context.conversationId); return { path: result.entry.path, action: result.action, bytes: app.workspace.bytesOf(result.entry.content), versions: result.entry.versions.length }; } },
        { id: 'read_file', name: 'Ler arquivo do projeto', description: 'Lê o conteúdo de um arquivo existente no workspace da conversa.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Caminho relativo', required: true }], execute: ({ path }, context) => { const entry = app.workspace.readFile(path, context.conversationId); return { path: entry.path, content: entry.content, bytes: app.workspace.bytesOf(entry.content) }; } },
        { id: 'update_file', name: 'Atualizar arquivo do projeto', description: 'Atualiza o conteúdo completo de um arquivo existente ou substitui um trecho específico.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Caminho relativo', required: true }, { key: 'content', label: 'Novo conteúdo completo', type: 'textarea' }, { key: 'search', label: 'Trecho exato a substituir' }, { key: 'replacement', label: 'Novo trecho', type: 'textarea' }], execute: ({ path, content, search, replacement }, context) => { const result = app.workspace.updateFile(path, content, context.conversationId, search || undefined, replacement); return { path: result.entry.path, action: 'updated', bytes: app.workspace.bytesOf(result.entry.content), versions: result.entry.versions.length }; } },
        { id: 'delete_file', name: 'Mover arquivo para a lixeira', description: 'Move um arquivo ou uma pasta do workspace para a lixeira recuperável.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Caminho relativo', required: true }], execute: ({ path }, context) => { const removed = app.workspace.remove(path, context.conversationId); return { path: app.workspace.safePath(path), action: 'trashed', items: removed.length }; } },
        { id: 'list_files', name: 'Listar arquivos do projeto', description: 'Lista arquivos e pastas reais do workspace da conversa sem expor os conteúdos.', ai: true, workspace: true, fields: [{ key: 'path', label: 'Pasta opcional', placeholder: 'assets' }], execute: ({ path }, context) => { const entries = app.workspace.list(context.conversationId, path || ''); return { path: path || '.', action: 'listed', entries: entries.map(entry => ({ path: entry.path, type: entry.type, bytes: entry.type === 'file' ? app.workspace.bytesOf(entry.content) : 0 })) }; } },
        { id: 'search_files', name: 'Buscar texto nos arquivos', description: 'Procura um texto nos nomes e conteúdos dos arquivos do workspace.', ai: true, workspace: true, fields: [{ key: 'query', label: 'Texto procurado', required: true }], execute: ({ query }, context) => { const search = String(query).toLowerCase(); const entries = app.workspace.list(context.conversationId).filter(entry => entry.type === 'file' && (entry.path.toLowerCase().includes(search) || entry.content.toLowerCase().includes(search))).slice(0, 100); return { path: '.', action: 'searched', query, matches: entries.map(entry => ({ path: entry.path, bytes: app.workspace.bytesOf(entry.content) })) }; } },
        { id: 'export_zip', name: 'Preparar projeto em ZIP', description: 'Verifica e prepara um arquivo ZIP do workspace. O download continua disponível no painel de arquivos.', ai: true, workspace: true, fields: [], execute: (_args, context) => { const archive = app.workspace.exportZip(context.conversationId, false); return { path: archive.filename, action: 'zip-ready', entries: archive.count, bytes: archive.size, message: 'Projeto pronto. Use o botão Baixar ZIP no painel de arquivos.' }; } }
    ];

    function get(id) { return registry.find(tool => tool.id === id) || null; }

    async function execute(id, parameters, context) {
        const tool = get(id);
        if (!tool) throw new Error(`Ferramenta desconhecida: ${id}`);
        const args = parameters && typeof parameters === 'object' && !Array.isArray(parameters) ? parameters : {};
        for (const field of tool.fields) if (field.required && !String(args[field.key] ?? '').trim()) throw new Error(`Informe: ${field.label}.`);
        const result = await tool.execute(args, context || {});
        return typeof result === 'string' ? result : JSON.stringify(result, null, 2);
    }

    function definitions(allowedTools) {
        const allowed = Array.isArray(allowedTools) ? new Set(allowedTools) : null;
        return registry.filter(tool => tool.ai && (!allowed || allowed.has(tool.id))).map(tool => ({
            name: tool.id,
            description: tool.description,
            parameters: {
                type: 'object',
                properties: Object.fromEntries(tool.fields.map(field => [field.key, { type: field.type === 'number' ? 'number' : field.type === 'checkbox' ? 'boolean' : 'string', description: field.label }])),
                required: tool.fields.filter(field => field.required).map(field => field.key)
            }
        }));
    }

    function renderList() {
        const container = clear(document.getElementById('tool-list'));
        registry.forEach(tool => {
            const button = element('button', { className: `tool-choice${tool.id === selectedToolId ? ' is-active' : ''}`, type: 'button', text: tool.name });
            button.addEventListener('click', () => { selectedToolId = tool.id; renderList(); renderWorkspace(); });
            container.append(button);
        });
    }

    function fieldControl(field) {
        let input;
        if (field.type === 'textarea') input = element('textarea', { rows: '5', placeholder: field.placeholder || '', id: `tool-${field.key}` });
        else if (field.type === 'select') {
            input = element('select', { id: `tool-${field.key}` });
            field.options.forEach(([value, label]) => input.append(element('option', { value, text: label })));
        } else if (field.type === 'checkbox') {
            input = element('input', { type: 'checkbox', id: `tool-${field.key}`, checked: field.value !== false });
            return element('label', { className: 'switch-field' }, element('span', { text: field.label }), input);
        } else input = element('input', { type: field.type || 'text', id: `tool-${field.key}`, placeholder: field.placeholder || '', value: field.value || '' });
        return element('label', { className: 'field' }, element('span', { text: field.label }), input);
    }

    function renderWorkspace() {
        const tool = get(selectedToolId);
        const container = clear(document.getElementById('tool-workspace'));
        if (!tool) return;
        lastResult = '';
        container.append(element('h3', { text: tool.name }), element('p', { text: tool.description }));
        tool.fields.forEach(field => container.append(fieldControl(field)));
        const button = element('button', { className: 'button button-primary button-small', type: 'button', text: tool.fields.length ? 'Executar' : 'Gerar resultado' });
        button.addEventListener('click', runSelected);
        const result = element('pre', { className: 'tool-result', id: 'tool-result', text: 'O resultado aparecerá aqui.' });
        container.append(button, result);
        if (!tool.fields.length) runSelected();
    }

    async function runSelected() {
        const tool = get(selectedToolId);
        const args = {};
        tool.fields.forEach(field => { const control = document.getElementById(`tool-${field.key}`); args[field.key] = field.type === 'checkbox' ? control.checked : field.type === 'number' ? Number(control.value) : control.value; });
        const output = document.getElementById('tool-result');
        try { lastResult = await execute(tool.id, args); output.textContent = lastResult; }
        catch (error) { lastResult = ''; output.textContent = error.message; app.ui && app.ui.toast(error.message, 'error'); }
    }

    function open() { renderList(); renderWorkspace(); app.ui.openDialog('tools-dialog'); }
    function result() { return lastResult; }

    app.tools = Object.freeze({ registry, get, execute, definitions, renderList, renderWorkspace, runSelected, open, result, evaluateExpression, sha256, encodeBase64, decodeBase64, colorConvert, lineDiff });
})(window);
