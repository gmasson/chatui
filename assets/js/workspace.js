/* Explorador virtual por conversa: arquivos, pastas, versões, lixeira e ZIP. */
(function initializeWorkspace(global) {
    'use strict';

    const app = global.ChatUI;
    const { element, clear, formatBytes } = app.utils;
    const encoder = new TextEncoder();
    let selectedPath = '';
    let showingTrash = false;

    function conversationFor(conversationId) {
        const identifier = conversationId || app.runtime?.generation?.conversationId || app.state?.activeConversationId;
        const conversation = app.state?.conversations.find(item => item.id === identifier);
        if (!conversation) throw new Error('Crie ou selecione uma conversa antes de gerenciar arquivos.');
        if (!conversation.workspace) conversation.workspace = { entries: [], trash: [] };
        return conversation;
    }

    function safePath(value) {
        const path = String(value || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
        if (!path || path.length > 512 || path.startsWith('/') || /^[A-Za-z]:/.test(path)) throw new Error('Informe um caminho relativo válido.');
        const parts = path.split('/');
        if (parts.length > 14 || parts.some(part => !part || part === '.' || part === '..' || part.length > 150 || /[<>:"|?*\x00-\x1f]/.test(part))) throw new Error('O caminho contém caracteres ou segmentos inválidos.');
        return parts.join('/');
    }

    function bytesOf(value) { return encoder.encode(String(value || '')).length; }
    function totalBytes(conversation) { return conversation.workspace.entries.filter(item => item.type === 'file').reduce((total, item) => total + bytesOf(item.content), 0); }

    function touch(conversation) {
        conversation.updatedAt = Date.now();
        app.store.scheduleSave();
        if (app.ui && conversation.id === app.state.activeConversationId) {
            render();
            app.ui.renderConversations();
        }
    }

    function ensureCapacity(conversation, additional) {
        if (conversation.workspace.entries.length + additional > app.config.maxWorkspaceEntries) throw new Error(`O workspace permite até ${app.config.maxWorkspaceEntries} arquivos e pastas.`);
    }

    function findEntry(path, conversationId) {
        return conversationFor(conversationId).workspace.entries.find(item => item.path === safePath(path)) || null;
    }

    function createFolder(path, conversationId, quiet) {
        const conversation = conversationFor(conversationId);
        const target = safePath(path);
        const parts = target.split('/');
        const candidates = parts.map((_part, index) => parts.slice(0, index + 1).join('/'));
        const existingFiles = candidates.find(candidate => conversation.workspace.entries.some(item => item.path === candidate && item.type === 'file'));
        if (existingFiles) throw new Error(`Já existe um arquivo em ${existingFiles}.`);
        const missing = candidates.filter(candidate => !conversation.workspace.entries.some(item => item.path === candidate));
        ensureCapacity(conversation, missing.length);
        let current = '';
        let created = null;
        for (const part of parts) {
            current = current ? `${current}/${part}` : part;
            const existing = conversation.workspace.entries.find(item => item.path === current);
            if (existing?.type === 'file') throw new Error(`Já existe um arquivo em ${current}.`);
            if (!existing) {
                created = { id: app.utils.createId('folder'), type: 'folder', path: current, createdAt: Date.now(), updatedAt: Date.now() };
                conversation.workspace.entries.push(created);
            }
        }
        if (created && !quiet) touch(conversation);
        return conversation.workspace.entries.find(item => item.path === target);
    }

    function writeFile(path, content, conversationId) {
        const conversation = conversationFor(conversationId);
        const target = safePath(path);
        const value = String(content ?? '');
        const size = bytesOf(value);
        if (size > app.config.maxWorkspaceFileBytes) throw new Error(`O arquivo ultrapassa ${formatBytes(app.config.maxWorkspaceFileBytes)}.`);
        const existing = conversation.workspace.entries.find(item => item.path === target);
        if (existing?.type === 'folder') throw new Error(`Já existe uma pasta em ${target}.`);
        const projected = totalBytes(conversation) - (existing ? bytesOf(existing.content) : 0) + size;
        if (projected > app.config.maxWorkspaceBytes) throw new Error(`O workspace ultrapassa ${formatBytes(app.config.maxWorkspaceBytes)}.`);
        const parent = target.split('/').slice(0, -1).join('/');
        const missingParents = parent ? parent.split('/').map((_part, index, all) => all.slice(0, index + 1).join('/')).filter(candidate => !conversation.workspace.entries.some(item => item.path === candidate)).length : 0;
        ensureCapacity(conversation, missingParents + (existing ? 0 : 1));
        if (parent) createFolder(parent, conversation.id, true);

        if (existing) {
            if (existing.content !== value) {
                existing.versions.push({ content: existing.content, updatedAt: existing.updatedAt });
                existing.versions = existing.versions.slice(-app.config.maxWorkspaceVersions);
                existing.content = value;
                existing.updatedAt = Date.now();
            }
            selectedPath = target;
            touch(conversation);
            return { entry: existing, action: 'updated' };
        }

        const entry = { id: app.utils.createId('file'), type: 'file', path: target, content: value, versions: [], createdAt: Date.now(), updatedAt: Date.now() };
        conversation.workspace.entries.push(entry);
        selectedPath = target;
        touch(conversation);
        return { entry, action: 'created' };
    }

    function readFile(path, conversationId) {
        const entry = findEntry(path, conversationId);
        if (!entry || entry.type !== 'file') throw new Error(`Arquivo não encontrado: ${safePath(path)}.`);
        return entry;
    }

    function updateFile(path, content, conversationId, search, replacement) {
        const existing = readFile(path, conversationId);
        let next = content;
        if (typeof search === 'string') {
            if (!search || !existing.content.includes(search)) throw new Error('O trecho informado não existe no arquivo.');
            next = existing.content.replace(search, String(replacement ?? ''));
        }
        return writeFile(path, next, conversationId);
    }

    function rename(path, newPath, conversationId) {
        const conversation = conversationFor(conversationId);
        const previous = safePath(path);
        const next = safePath(newPath);
        if (previous === next) return findEntry(previous, conversation.id);
        const source = findEntry(previous, conversation.id);
        if (!source) throw new Error('Arquivo ou pasta não encontrado.');
        if (source.type === 'folder' && next.startsWith(`${previous}/`)) throw new Error('Uma pasta não pode ser movida para dentro dela mesma.');
        const affected = conversation.workspace.entries.filter(item => item.path === previous || item.path.startsWith(`${previous}/`));
        const destinations = affected.map(item => `${next}${item.path.slice(previous.length)}`);
        if (conversation.workspace.entries.some(item => !affected.includes(item) && destinations.includes(item.path))) throw new Error('Já existe um arquivo ou pasta no destino.');
        const parent = next.split('/').slice(0, -1).join('/');
        if (parent) createFolder(parent, conversation.id, true);
        affected.forEach((item, index) => { item.path = destinations[index]; item.updatedAt = Date.now(); });
        if (selectedPath === previous || selectedPath.startsWith(`${previous}/`)) selectedPath = `${next}${selectedPath.slice(previous.length)}`;
        touch(conversation);
        return source;
    }

    function remove(path, conversationId) {
        const conversation = conversationFor(conversationId);
        const target = safePath(path);
        const removed = conversation.workspace.entries.filter(item => item.path === target || item.path.startsWith(`${target}/`));
        if (!removed.length) throw new Error('Arquivo ou pasta não encontrado.');
        conversation.workspace.entries = conversation.workspace.entries.filter(item => !removed.includes(item));
        conversation.workspace.trash = [...removed, ...conversation.workspace.trash.filter(item => !removed.some(deleted => deleted.path === item.path))].slice(0, 200);
        if (selectedPath === target || selectedPath.startsWith(`${target}/`)) selectedPath = '';
        touch(conversation);
        return removed;
    }

    function restore(path, conversationId) {
        const conversation = conversationFor(conversationId);
        const target = safePath(path);
        const restoring = conversation.workspace.trash.filter(item => item.path === target || item.path.startsWith(`${target}/`));
        if (!restoring.length) throw new Error('Item não encontrado na lixeira.');
        if (restoring.some(item => conversation.workspace.entries.some(existing => existing.path === item.path))) throw new Error('Já existe um item com esse caminho. Renomeie-o antes de restaurar.');
        const parent = target.split('/').slice(0, -1).join('/');
        const missingParents = parent ? parent.split('/').map((_part, index, all) => all.slice(0, index + 1).join('/')).filter(candidate => !conversation.workspace.entries.some(item => item.path === candidate) && !restoring.some(item => item.path === candidate)).length : 0;
        ensureCapacity(conversation, restoring.length + missingParents);
        const restoredBytes = restoring.filter(item => item.type === 'file').reduce((total, item) => total + bytesOf(item.content), 0);
        if (totalBytes(conversation) + restoredBytes > app.config.maxWorkspaceBytes) throw new Error('A restauração ultrapassaria o limite do workspace.');
        if (parent) createFolder(parent, conversation.id, true);
        conversation.workspace.entries.push(...restoring);
        conversation.workspace.trash = conversation.workspace.trash.filter(item => !restoring.includes(item));
        selectedPath = restoring.find(item => item.type === 'file')?.path || '';
        touch(conversation);
        return restoring;
    }

    function restoreVersion(path, index, conversationId) {
        const entry = readFile(path, conversationId);
        const version = entry.versions[Number(index)];
        if (!version) throw new Error('Versão anterior não encontrada.');
        return writeFile(path, version.content, conversationId);
    }

    function list(conversationId, prefix) {
        const conversation = conversationFor(conversationId);
        const normalized = prefix ? safePath(prefix) : '';
        return conversation.workspace.entries.filter(item => !normalized || item.path === normalized || item.path.startsWith(`${normalized}/`)).slice().sort((first, second) => first.path.localeCompare(second.path, 'pt-BR', { numeric: true }));
    }

    function exportZip(conversationId, download) {
        const conversation = conversationFor(conversationId);
        const entries = list(conversation.id);
        const blob = app.zip.create(entries);
        const filename = `${app.utils.slug(conversation.title)}.zip`;
        if (download !== false) app.utils.download(filename, blob, 'application/zip');
        return { blob, filename, count: entries.length, size: blob.size };
    }

    function treeButton(entry) {
        const depth = entry.path.split('/').length - 1;
        const name = entry.path.split('/').at(-1);
        const row = element('div', { className: `workspace-row${entry.path === selectedPath ? ' is-selected' : ''}`, dataset: { entryDepth: String(Math.min(depth, 10)) } });
        const open = element('button', { className: 'workspace-entry', type: 'button', title: entry.path, dataset: { workspacePath: entry.path }, text: `${entry.type === 'folder' ? '▸' : '◫'} ${name}` });
        const actions = element('span', { className: 'workspace-entry-actions' });
        if (showingTrash) {
            const restoreButton = element('button', { className: 'workspace-mini-button', type: 'button', title: 'Restaurar', text: '↶' });
            restoreButton.addEventListener('click', () => runAction(() => restore(entry.path)));
            actions.append(restoreButton);
        } else {
            if (entry.type === 'file') {
                const downloadButton = element('button', { className: 'workspace-mini-button', type: 'button', title: 'Baixar arquivo', text: '↓' });
                downloadButton.addEventListener('click', () => downloadFile(entry.path));
                actions.append(downloadButton);
            }
            const more = element('button', { className: 'workspace-mini-button', type: 'button', title: 'Renomear', text: '✎' });
            more.addEventListener('click', () => { const next = global.prompt('Novo caminho:', entry.path); if (next) runAction(() => rename(entry.path, next)); });
            const deletion = element('button', { className: 'workspace-mini-button danger-text', type: 'button', title: 'Enviar para a lixeira', text: '×' });
            deletion.addEventListener('click', () => runAction(() => remove(entry.path)));
            actions.append(more, deletion);
        }
        open.addEventListener('click', () => { if (entry.type === 'file' && !showingTrash) select(entry.path); });
        row.append(open, actions);
        return row;
    }

    function runAction(callback) {
        try { const result = callback(); app.ui?.toast('Operação concluída.', 'success'); return result; }
        catch (error) { app.ui?.toast(error.message, 'error'); return null; }
    }

    function render() {
        const tree = document.getElementById('workspace-tree');
        const summary = document.getElementById('workspace-summary');
        const editor = document.getElementById('workspace-editor');
        if (!tree || !summary || !editor || !app.state) return;
        clear(tree);
        const conversation = app.ui?.currentConversation();
        if (!conversation) { summary.textContent = 'Selecione uma conversa.'; editor.hidden = true; tree.append(element('p', { className: 'workspace-empty', text: 'Os arquivos aparecerão aqui.' })); return; }
        if (!conversation.workspace) conversation.workspace = { entries: [], trash: [] };
        const collection = showingTrash ? conversation.workspace.trash : list(conversation.id);
        const search = String(document.getElementById('workspace-search')?.value || '').trim().toLowerCase();
        const filtered = collection.filter(item => !search || item.path.toLowerCase().includes(search));
        const files = conversation.workspace.entries.filter(item => item.type === 'file');
        summary.textContent = `${files.length} ${files.length === 1 ? 'arquivo' : 'arquivos'} · ${formatBytes(totalBytes(conversation))}${showingTrash ? ' · lixeira' : ''}`;
        filtered.forEach(item => tree.append(treeButton(item)));
        if (!filtered.length) tree.append(element('p', { className: 'workspace-empty', text: showingTrash ? 'A lixeira está vazia.' : search ? 'Nenhum resultado encontrado.' : 'Crie arquivos ou peça para a IA criar um projeto.' }));

        const current = !showingTrash && conversation.workspace.entries.find(item => item.type === 'file' && item.path === selectedPath);
        editor.hidden = !current;
        if (!current) {
            document.getElementById('workspace-diff-view').hidden = true;
            document.getElementById('workspace-diff-file').hidden = true;
            return;
        }
        document.getElementById('workspace-editor-title').textContent = current.path;
        const textarea = document.getElementById('workspace-file-content');
        if (document.activeElement !== textarea || textarea.dataset.path !== current.path) textarea.value = current.content;
        textarea.dataset.path = current.path;
        document.getElementById('workspace-file-meta').textContent = `${formatBytes(bytesOf(current.content))} · ${current.versions.length} ${current.versions.length === 1 ? 'versão anterior' : 'versões anteriores'}`;
        const diffButton = document.getElementById('workspace-diff-file');
        diffButton.hidden = !current.versions.length;
        diffButton.textContent = 'Ver diff';
        document.getElementById('workspace-diff-view').hidden = true;
        const versions = clear(document.getElementById('workspace-versions'));
        if (current.versions.length) {
            versions.append(element('option', { value: '', text: 'Restaurar versão anterior…' }));
            current.versions.slice().reverse().forEach((version, reversed) => versions.append(element('option', { value: String(current.versions.length - 1 - reversed), text: `${new Date(version.updatedAt).toLocaleString('pt-BR')} · ${formatBytes(bytesOf(version.content))}` })));
        }
        versions.hidden = !current.versions.length;
    }

    function select(path) { selectedPath = safePath(path); showingTrash = false; render(); }
    function open() { document.getElementById('app-shell').classList.add('workspace-open'); document.getElementById('toggle-workspace')?.setAttribute('aria-expanded', 'true'); render(); }
    function close() { document.getElementById('app-shell').classList.remove('workspace-open'); document.getElementById('toggle-workspace')?.setAttribute('aria-expanded', 'false'); }
    function toggle() { document.getElementById('app-shell').classList.contains('workspace-open') ? close() : open(); }

    function downloadFile(path, conversationId) {
        const entry = readFile(path, conversationId);
        const name = entry.path.split('/').at(-1);
        app.utils.download(name, entry.content, 'text/plain;charset=utf-8');
        return entry;
    }

    async function importFiles(files) {
        const conversation = conversationFor();
        for (const file of Array.from(files || [])) {
            if (file.size > app.config.maxWorkspaceFileBytes) throw new Error(`${file.name} ultrapassa o limite permitido.`);
            const path = file.webkitRelativePath || file.name;
            writeFile(path, await file.text(), conversation.id);
        }
        render();
    }

    function computeDiff(oldText, newText) {
        const oldLines = String(oldText || '').split('\n');
        const newLines = String(newText || '').split('\n');
        const result = [];
        let i = 0, j = 0;

        while (i < oldLines.length || j < newLines.length) {
            if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
                result.push({ type: 'context', content: oldLines[i], oldLine: i + 1, newLine: j + 1 });
                i++; j++;
            } else {
                let found = false;
                for (let look = 1; look <= 3; look++) {
                    if (j + look < newLines.length && i < oldLines.length && oldLines[i] === newLines[j + look]) {
                        for (let k = 0; k < look; k++) result.push({ type: 'added', content: newLines[j + k], newLine: j + k + 1 });
                        j += look;
                        found = true;
                        break;
                    }
                    if (i + look < oldLines.length && j < newLines.length && oldLines[i + look] === newLines[j]) {
                        for (let k = 0; k < look; k++) result.push({ type: 'removed', content: oldLines[i + k], oldLine: i + k + 1 });
                        i += look;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    if (i < oldLines.length) { result.push({ type: 'removed', content: oldLines[i], oldLine: i + 1 }); i++; }
                    if (j < newLines.length) { result.push({ type: 'added', content: newLines[j], newLine: j + 1 }); j++; }
                }
            }
        }
        return result;
    }

    function renderDiff(oldText, newText) {
        const container = document.getElementById('workspace-diff-view');
        clear(container);
        const diff = computeDiff(oldText, newText);
        if (!diff.length || diff.every(line => line.type === 'context')) {
            container.append(element('p', { className: 'diff-empty', text: 'Nenhuma alteração detectada.' }));
            return;
        }
        diff.forEach(line => {
            const row = element('div', { className: `diff-line is-${line.type}` });
            row.append(element('span', { className: 'diff-line-number', text: line.oldLine ? String(line.oldLine) : '' }));
            row.append(element('span', { className: 'diff-line-number', text: line.newLine ? String(line.newLine) : '' }));
            row.append(element('span', { className: 'diff-line-content', text: line.content || ' ' }));
            container.append(row);
        });
    }

    function bindEvents() {
        document.getElementById('toggle-workspace').addEventListener('click', toggle);
        document.getElementById('close-workspace').addEventListener('click', close);
        document.getElementById('workspace-search').addEventListener('input', render);
        document.getElementById('workspace-new-file').addEventListener('click', () => { const path = global.prompt('Caminho do novo arquivo:', 'index.html'); if (path) runAction(() => writeFile(path, '')); });
        document.getElementById('workspace-new-folder').addEventListener('click', () => { const path = global.prompt('Caminho da pasta:', 'assets'); if (path) runAction(() => createFolder(path)); });
        document.getElementById('workspace-import').addEventListener('click', () => document.getElementById('workspace-import-input').click());
        document.getElementById('workspace-import-input').addEventListener('change', async event => { try { await importFiles(event.target.files); app.ui.toast('Arquivos importados.', 'success'); } catch (error) { app.ui.toast(error.message, 'error'); } event.target.value = ''; });
        document.getElementById('workspace-export').addEventListener('click', () => runAction(() => exportZip()));
        document.getElementById('workspace-trash').addEventListener('click', () => { showingTrash = !showingTrash; selectedPath = ''; render(); });
        document.getElementById('workspace-save-file').addEventListener('click', () => runAction(() => writeFile(selectedPath, document.getElementById('workspace-file-content').value)));
        document.getElementById('workspace-download-file').addEventListener('click', () => runAction(() => downloadFile(selectedPath)));
        document.getElementById('workspace-versions').addEventListener('change', event => { if (event.target.value !== '') runAction(() => restoreVersion(selectedPath, Number(event.target.value))); });
        document.getElementById('workspace-diff-file').addEventListener('click', () => {
            const current = findEntry(selectedPath);
            if (!current || !current.versions.length) return;
            const previous = current.versions.at(-1);
            const view = document.getElementById('workspace-diff-view');
            const button = document.getElementById('workspace-diff-file');
            const isVisible = !view.hidden;
            if (isVisible) { view.hidden = true; button.textContent = 'Ver diff'; return; }
            renderDiff(previous.content, current.content);
            view.hidden = false;
            button.textContent = 'Ocultar diff';
        });
        document.getElementById('workspace-file-content').addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); runAction(() => writeFile(selectedPath, event.currentTarget.value)); } });
    }

    app.workspace = Object.freeze({ safePath, bytesOf, totalBytes, findEntry, createFolder, writeFile, readFile, updateFile, rename, remove, restore, restoreVersion, list, exportZip, downloadFile, importFiles, render, select, open, close, toggle, bindEvents, conversationFor });
})(window);
