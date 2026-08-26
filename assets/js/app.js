/* Inicialização e fluxo principal: provedores, agentes, skills e projetos locais. */
(function initializeApplication(global) {
    'use strict';

    const app = global.ChatUI;
    app.runtime = { attachments: [], generation: null, abortController: null, recognition: null };

    function createConversation(title) {
        const now = Date.now();
        const conversation = { id: app.utils.createId('chat'), title: String(title || 'Nova conversa'), messages: [], createdAt: now, updatedAt: now, systemPrompt: '', pinned: false, skillIds: [], workspace: { entries: [], trash: [] } };
        app.state.conversations.unshift(conversation);
        app.state.activeConversationId = conversation.id;
        app.store.scheduleSave();
        app.ui.renderConversations();
        app.ui.renderMessages();
        app.workspace.render();
        if (global.innerWidth <= 760) app.ui.toggleSidebar(true);
        document.getElementById('message-input').focus();
        return conversation;
    }

    function selectConversation(id) {
        if (!app.state.conversations.some(item => item.id === id)) return;
        app.state.activeConversationId = id;
        app.store.scheduleSave();
        app.ui.renderConversations();
        app.ui.renderMessages();
        app.workspace.render();
        if (global.innerWidth <= 760) app.ui.toggleSidebar(true);
    }

    function addMessage(conversation, value) {
        const message = app.store.normalizeMessage({ id: app.utils.createId('message'), createdAt: Date.now(), ...value });
        if (!message) throw new Error('Mensagem inválida.');
        conversation.messages.push(message);
        conversation.updatedAt = Date.now();
        app.store.scheduleSave();
        return message;
    }

    function automaticTitle(conversation, text) {
        if (conversation.title !== 'Nova conversa' || conversation.messages.filter(message => message.role === 'user').length !== 1) return;
        const normalized = String(text).replace(/\s+/g, ' ').trim();
        conversation.title = normalized.length > 56 ? `${normalized.slice(0, 55).trim()}…` : normalized || 'Nova conversa';
    }

    function buildContext(conversation) {
        return conversation.messages.filter(message => ['user', 'assistant'].includes(message.role) && !message.isError).slice(-app.state.settings.contextWindow).map(message => ({ role: message.role, content: message.content, attachments: message.attachments || [] }));
    }

    function uniqueTraces(traces) {
        const seen = new Set();
        return traces.filter(trace => {
            const signature = `${trace.type}\u0000${trace.name}\u0000${trace.content}`;
            if (seen.has(signature)) return false;
            seen.add(signature);
            return true;
        });
    }

    function showGenerationControls(active) {
        document.getElementById('send-message').hidden = active;
        document.getElementById('stop-generation').hidden = !active;
    }

    async function generateForConversation(conversation) {
        if (app.runtime.generation) { app.ui.toast('Aguarde ou interrompa a resposta atual.', 'error'); return; }

        let resolved;
        let chosen;
        try {
            resolved = app.providers.resolveSelection(app.state.settings.activeModel);
            chosen = app.agents.selectedAgents();
            app.agents.validate(app.state.settings.workflowMode, chosen);
        } catch (error) {
            app.ui.toast(error.message, 'error');
            if (!app.state.profiles.length) app.ui.openSettings('providers');
            return;
        }

        const controller = new AbortController();
        app.runtime.abortController = controller;
        app.runtime.generation = { conversationId: conversation.id, text: '', reasoningSummary: '', status: 'Preparando resposta…', traces: [], providerName: resolved.profile.name, model: resolved.model };
        showGenerationControls(true);
        app.ui.renderMessages();

        try {
            const context = buildContext(conversation);
            const skillInstructions = app.skills.instructionsFor(conversation);
            const files = app.workspace.list(conversation.id).slice(0, 80).map(entry => entry.path).join(', ');
            const workspaceInstruction = `Você pode criar e editar arquivos reais no workspace da conversa usando as ferramentas autorizadas. Quando a pessoa pedir um projeto, crie os arquivos reais com write_file. Arquivos existentes: ${files || 'nenhum'}. Nunca exija Node.js, npm, Composer, build ou instalações quando o projeto puder funcionar diretamente no navegador.`;
            const result = await app.agents.orchestrate({
                mode: app.state.settings.workflowMode,
                agents: chosen,
                selection: app.state.settings.activeModel,
                messages: context,
                basePrompt: [conversation.systemPrompt || app.state.settings.systemPrompt, skillInstructions, workspaceInstruction].filter(Boolean).join('\n\n'),
                allowedTools: app.skills.allowedToolsFor(conversation),
                conversationId: conversation.id,
                thinkingMode: app.state.settings.thinkingMode,
                signal: controller.signal,
                stream: app.state.settings.streaming,
                onToken: (_delta, current) => app.ui.updateGeneration(current),
                onReasoning: (_delta, current) => { if (app.runtime.generation) app.runtime.generation.reasoningSummary = current; },
                onReset: () => app.ui.updateGeneration('', true),
                onStatus: status => app.ui.setGenerationStatus(status),
                onTrace: trace => {
                    if (!app.runtime.generation || app.runtime.generation.conversationId !== conversation.id) return;
                    app.runtime.generation.traces.push(trace);
                    if (trace.type === 'tool') app.ui.setGenerationStatus(`Ferramenta ${trace.name} concluída…`);
                    if (trace.type === 'workspace') { app.ui.setGenerationStatus(`Arquivo ${trace.filePath || trace.name} processado…`); app.workspace.render(); }
                }
            });

            const text = String(result.text || '').trim();
            if (!text) throw new Error('O modelo não retornou conteúdo textual. Tente outro modelo ou ajuste os parâmetros.');
            const fallbackUsage = { input: app.utils.estimateTokens(context.map(message => message.content).join('\n')), output: app.utils.estimateTokens(text), estimated: true };
            const traces = uniqueTraces([...(app.runtime.generation?.traces || []), ...(result.traces || [])]);
            const generatedFiles = [];
            const filePaths = new Set();
            traces.filter(trace => trace.type === 'workspace').forEach(trace => {
                const metadata = app.utils.safeJsonParse(trace.content, null);
                if (!metadata || !['created', 'updated', 'zip-ready'].includes(metadata.action) || !metadata.path || filePaths.has(metadata.path)) return;
                filePaths.add(metadata.path);
                generatedFiles.push({ path: metadata.path, action: metadata.action });
            });
            addMessage(conversation, { role: 'assistant', content: text, profileId: result.profile.id, providerName: result.profile.name, model: result.model, usage: result.usage && (result.usage.input || result.usage.output) ? result.usage : fallbackUsage, traces, generatedFiles, reasoningSummary: result.reasoningSummary || app.runtime.generation?.reasoningSummary || '' });
        } catch (error) {
            if (error.name === 'AbortError') {
                const partial = app.runtime.generation?.text.trim();
                if (partial) addMessage(conversation, { role: 'assistant', content: `${partial}\n\n_Resposta interrompida._`, profileId: resolved.profile.id, providerName: resolved.profile.name, model: resolved.model });
                app.ui.toast('Geração interrompida.');
            } else {
                controller.abort();
                addMessage(conversation, { role: 'system', content: app.providers.formatError(error), isError: true });
            }
        } finally {
            app.runtime.generation = null;
            app.runtime.abortController = null;
            showGenerationControls(false);
            app.ui.renderConversations();
            if (app.state.activeConversationId === conversation.id) app.ui.renderMessages();
            app.workspace.render();
            app.store.flush().catch(error => app.ui.toast(error.message, 'error'));
        }
    }

    async function runSlashCommand(content) {
        const match = content.match(/^\/(help|ajuda|clear|limpar|new|nova|tools|ferramentas|agents|agentes|skills|files|arquivos|zip|time|hora|calc|model)\b(?:\s+([\s\S]*))?$/i);
        if (!match) return false;
        const command = match[1].toLowerCase();
        const argument = match[2] || '';
        let conversation = app.ui.currentConversation();
        const input = document.getElementById('message-input');

        if (['new', 'nova'].includes(command)) { createConversation(); input.value = ''; return true; }
        if (['tools', 'ferramentas'].includes(command)) { input.value = ''; app.tools.open(); return true; }
        if (['agents', 'agentes'].includes(command)) { input.value = ''; app.ui.openAgents(); return true; }
        if (command === 'skills') { input.value = ''; app.skills.open(); return true; }
        if (['files', 'arquivos'].includes(command)) { input.value = ''; app.workspace.open(); return true; }
        if (!conversation) conversation = createConversation();

        if (command === 'zip') {
            input.value = '';
            try { app.workspace.exportZip(conversation.id); app.ui.toast('Projeto exportado em ZIP.', 'success'); }
            catch (error) { app.ui.toast(error.message, 'error'); }
            return true;
        }

        if (['clear', 'limpar'].includes(command)) {
            if (global.confirm('Apagar todas as mensagens desta conversa?')) { conversation.messages = []; conversation.updatedAt = Date.now(); app.store.scheduleSave(); app.ui.renderMessages(); }
            input.value = '';
            return true;
        }

        if (command === 'model') {
            const found = app.state.profiles.flatMap(profile => profile.models.map(model => ({ profile, model }))).find(item => normalizeModel(item.model) === normalizeModel(argument));
            if (!found) app.ui.toast('Modelo não encontrado nas configurações.', 'error');
            else { app.state.settings.activeModel = app.utils.makeModelSelection(found.profile.id, found.model); app.ui.updateModelSelectors(); app.store.scheduleSave(); app.ui.toast(`Modelo alterado para ${found.model}.`, 'success'); }
            input.value = '';
            return true;
        }

        let result;
        if (['help', 'ajuda'].includes(command)) result = '**Comandos disponíveis**\n\n- `/help`: mostra esta lista.\n- `/new`: cria uma conversa.\n- `/clear`: limpa a conversa.\n- `/tools`: abre as ferramentas.\n- `/agents`: abre os agentes.\n- `/skills`: abre as skills.\n- `/files`: abre os arquivos.\n- `/zip`: baixa o projeto.\n- `/time`: mostra a data e a hora.\n- `/calc expressão`: calcula localmente.\n- `/model identificador`: troca o modelo.';
        else if (['time', 'hora'].includes(command)) result = await app.tools.execute('datetime', {});
        else {
            try { result = await app.tools.execute('calculate', { expression: argument }); }
            catch (error) { app.ui.toast(error.message, 'error'); return true; }
        }

        input.value = '';
        addMessage(conversation, { role: 'assistant', content: result, providerName: 'Ferramenta local', model: 'Navegador' });
        app.ui.renderConversations();
        app.ui.renderMessages();
        app.workspace.render();
        resizeComposer();
        return true;
    }

    function normalizeModel(value) { return String(value || '').trim().toLowerCase(); }

    async function sendMessage() {
        if (app.runtime.generation) return;
        const input = document.getElementById('message-input');
        let content = input.value.trim();
        if (!content && !app.runtime.attachments.length) return;
        if (content.startsWith('/') && await runSlashCommand(content)) return;

        try {
            app.providers.resolveSelection(app.state.settings.activeModel);
            app.agents.validate(app.state.settings.workflowMode, app.agents.selectedAgents());
        } catch (error) {
            app.ui.toast(error.message, 'error');
            if (!app.state.profiles.length) app.ui.openSettings('providers');
            return;
        }

        let conversation = app.ui.currentConversation();
        if (!conversation) conversation = createConversation();
        if (!content) content = 'Analise os arquivos anexados.';
        const attachments = app.runtime.attachments.map(file => ({ ...file }));
        addMessage(conversation, { role: 'user', content, attachments });
        automaticTitle(conversation, content);
        app.runtime.attachments = [];
        input.value = '';
        resizeComposer();
        app.ui.renderAttachmentList();
        app.ui.renderConversations();
        app.ui.renderMessages();
        await generateForConversation(conversation);
    }

    function stopGeneration() { if (app.runtime.abortController) app.runtime.abortController.abort(); }

    function resizeComposer() {
        const input = document.getElementById('message-input');
        input.style.height = 'auto';
        input.style.height = `${Math.min(input.scrollHeight, Math.round(global.innerHeight * .36), 260)}px`;
        document.getElementById('character-count').textContent = input.value.length.toLocaleString('pt-BR');
    }

    async function fileToAttachment(file) {
        const image = /^image\/(?:png|jpeg|webp|gif)$/.test(file.type);
        const accepted = /\.(?:txt|md|json|csv|html?|css|js|mjs|ts|tsx|jsx|py|php|xml|ya?ml|toml|sql|sh|c|cpp|h|java|go|rs|log)$/i.test(file.name);
        if (!image && !accepted && !(file.type || '').startsWith('text/')) throw new Error(`${file.name}: tipo de arquivo não aceito.`);
        const maxSize = image ? app.config.maxAttachmentBytes : app.config.maxTextAttachmentBytes;
        if (file.size > maxSize) throw new Error(`${file.name}: limite de ${app.utils.formatBytes(maxSize)} excedido.`);
        const attachment = { id: app.utils.createId('attachment'), name: file.name, type: file.type || 'text/plain', size: file.size };
        if (image) {
            attachment.dataUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error(`Falha ao ler ${file.name}.`)); reader.readAsDataURL(file); });
        } else attachment.content = await file.text();
        return attachment;
    }

    async function addAttachments(files) {
        for (const file of files) {
            if (app.runtime.attachments.length >= app.config.maxAttachments) { app.ui.toast(`Limite de ${app.config.maxAttachments} anexos por mensagem.`, 'error'); break; }
            try { app.runtime.attachments.push(await fileToAttachment(file)); }
            catch (error) { app.ui.toast(error.message, 'error'); }
        }
        app.ui.renderAttachmentList();
    }

    function messageById(id) {
        const conversation = app.ui.currentConversation();
        if (!conversation) return { conversation: null, message: null, index: -1 };
        const index = conversation.messages.findIndex(item => item.id === id);
        return { conversation, message: index < 0 ? null : conversation.messages[index], index };
    }

    async function messageAction(action, id) {
        if (app.runtime.generation && action !== 'copy') { app.ui.toast('Aguarde o término da resposta atual.', 'error'); return; }
        const { conversation, message, index } = messageById(id);
        if (!message) return;

        if (action === 'copy') { try { await app.utils.copy(message.content); app.ui.toast('Mensagem copiada.', 'success'); } catch (error) { app.ui.toast(error.message, 'error'); } return; }
        if (action === 'speak' && 'speechSynthesis' in global) {
            global.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(message.content.slice(0, 12000));
            utterance.lang = 'pt-BR';
            global.speechSynthesis.speak(utterance);
            return;
        }

        if (action === 'delete') {
            if (!global.confirm('Excluir esta mensagem?')) return;
            conversation.messages.splice(index, 1);
            conversation.updatedAt = Date.now();
            app.store.scheduleSave();
            app.ui.renderConversations();
            app.ui.renderMessages(true);
            return;
        }

        if (action === 'edit') {
            if (index < conversation.messages.length - 1 && !global.confirm('Editar esta mensagem removerá as respostas posteriores. Continuar?')) return;
            conversation.messages.splice(index);
            document.getElementById('message-input').value = message.content;
            app.runtime.attachments = message.attachments.map(file => ({ ...file }));
            conversation.updatedAt = Date.now();
            app.store.scheduleSave();
            app.ui.renderAttachmentList();
            app.ui.renderMessages();
            resizeComposer();
            document.getElementById('message-input').focus();
            return;
        }

        if (action === 'resend') {
            if (index < 0) return;
            conversation.messages.splice(index);
            conversation.updatedAt = Date.now();
            app.store.scheduleSave();
            app.ui.renderMessages();
            document.getElementById('message-input').value = message.content;
            app.runtime.attachments = message.attachments.map(file => ({ ...file }));
            app.ui.renderAttachmentList();
            resizeComposer();
            await sendMessage();
            return;
        }

        if (action === 'regenerate') {
            conversation.messages.splice(index);
            conversation.updatedAt = Date.now();
            app.store.scheduleSave();
            app.ui.renderMessages();
            await generateForConversation(conversation);
        }
    }

    function exportConversation(format) {
        const conversation = app.ui.currentConversation();
        if (!conversation) { app.ui.toast('Crie uma conversa primeiro.', 'error'); return; }
        const filename = `${app.utils.slug(conversation.title)}.${format}`;
        if (format === 'json') { app.utils.download(filename, JSON.stringify({ format: 'chatui-conversation', version: app.config.version, conversation }, null, 2), 'application/json'); return; }
        const markdown = format === 'md';
        let output = `${markdown ? '# ' : ''}${conversation.title}\n\n`;
        conversation.messages.forEach(message => {
            const role = message.role === 'user' ? 'Você' : message.providerName || message.role === 'system' ? message.providerName || 'Sistema' : 'Assistente';
            const model = message.model ? ` (${message.model})` : '';
            output += `${markdown ? '## ' : ''}${role}${model}\n\n${message.content}\n\n${markdown ? '---\n\n' : ''}`;
        });
        app.utils.download(filename, output, markdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8');
    }

    function conversationAction(action) {
        const conversation = app.ui.currentConversation();
        document.getElementById('conversation-menu').hidden = true;
        document.getElementById('conversation-menu-trigger').setAttribute('aria-expanded', 'false');
        if (!conversation) { app.ui.toast('Crie uma conversa primeiro.', 'error'); return; }

        if (action.startsWith('export-')) { exportConversation(action.slice(7)); return; }
        if (action === 'prompt') { app.ui.openPrompt(); return; }

        if (action === 'rename') {
            const title = global.prompt('Novo nome da conversa:', conversation.title);
            if (!title?.trim()) return;
            conversation.title = title.trim().slice(0, 180);
        } else if (action === 'pin') conversation.pinned = !conversation.pinned;
        else if (action === 'duplicate') {
            const copy = typeof global.structuredClone === 'function' ? global.structuredClone(conversation) : JSON.parse(JSON.stringify(conversation));
            copy.id = app.utils.createId('chat');
            copy.title = `${conversation.title} (cópia)`;
            copy.createdAt = Date.now();
            copy.updatedAt = copy.createdAt;
            copy.messages.forEach(message => { message.id = app.utils.createId('message'); });
            app.state.conversations.unshift(copy);
            app.state.activeConversationId = copy.id;
        } else if (action === 'clear') {
            if (!global.confirm('Apagar todas as mensagens desta conversa?')) return;
            conversation.messages = [];
        } else if (action === 'delete') {
            if (!global.confirm(`Excluir a conversa "${conversation.title}"?`)) return;
            app.state.conversations = app.state.conversations.filter(item => item.id !== conversation.id);
            app.state.activeConversationId = app.state.conversations[0]?.id || null;
        }

        conversation.updatedAt = Date.now();
        app.store.scheduleSave();
        app.ui.renderConversations();
        app.ui.renderMessages();
        app.workspace.render();
    }

    function exportBackup(includeSecrets) {
        const data = app.store.exportData(Boolean(includeSecrets));
        app.utils.download(`chatui-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
        document.getElementById('include-secrets').checked = false;
        app.ui.toast(includeSecrets ? 'Backup exportado com chaves. Proteja o arquivo.' : 'Backup exportado sem chaves.', 'success');
    }

    async function importBackup(file) {
        if (!file) return;
        if (file.size > 35 * 1024 * 1024) { app.ui.toast('O backup ultrapassa o limite de 35 MB.', 'error'); return; }
        try {
            const candidate = JSON.parse(await file.text());
            if (!global.confirm('A importação substituirá as conversas, provedores e agentes atuais. Continuar?')) return;
            await app.store.importData(candidate);
            app.ui.fullRender();
            app.ui.populateSettings();
            app.ui.toast('Backup importado.', 'success');
        } catch (error) { app.ui.toast(`Falha ao importar: ${error.message}`, 'error'); }
    }

    async function importProviders(file) {
        if (!file) return null;
        if (file.size > 1024 * 1024) throw new Error('O arquivo ultrapassa 1 MB.');
        const candidate = JSON.parse(await file.text());
        const items = Array.isArray(candidate.profiles) ? candidate.profiles : Array.isArray(candidate) ? candidate : [candidate.profile || candidate];
        const valid = items.map(item => app.store.normalizeProfile(item)).filter(Boolean);
        if (!valid.length) throw new Error('O arquivo não contém provedores válidos.');
        const added = [];
        for (const item of valid) {
            if (app.state.profiles.some(existing => existing.id === item.id)) item.id = app.utils.createId('provider');
            app.state.profiles.push(item);
            added.push(item);
        }
        app.store.scheduleSave();
        return added;
    }

    function toggleTheme() {
        app.state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        app.ui.applyAppearance();
        app.store.scheduleSave();
    }

    function setupSpeech() {
        const Recognition = global.SpeechRecognition || global.webkitSpeechRecognition;
        const button = document.getElementById('voice-input');
        if (!Recognition) return;
        button.hidden = false;
        button.addEventListener('click', () => {
            if (app.runtime.recognition) { app.runtime.recognition.stop(); app.runtime.recognition = null; button.textContent = '♬'; return; }
            const recognition = new Recognition();
            recognition.lang = 'pt-BR';
            recognition.interimResults = false;
            recognition.maxAlternatives = 1;
            recognition.onresult = event => { const input = document.getElementById('message-input'); input.value += `${input.value ? ' ' : ''}${event.results[0][0].transcript}`; resizeComposer(); };
            recognition.onerror = event => { if (event.error !== 'aborted') app.ui.toast(`Reconhecimento de voz: ${event.error}`, 'error'); };
            recognition.onend = () => { app.runtime.recognition = null; button.textContent = '♬'; };
            app.runtime.recognition = recognition;
            button.textContent = '■';
            recognition.start();
        });
    }

    function setupDragAndDrop() {
        const composer = document.getElementById('composer');
        ['dragenter', 'dragover'].forEach(name => composer.addEventListener(name, event => { event.preventDefault(); composer.classList.add('is-drop-target'); }));
        ['dragleave', 'dragend'].forEach(name => composer.addEventListener(name, () => composer.classList.remove('is-drop-target')));
        composer.addEventListener('drop', event => { event.preventDefault(); composer.classList.remove('is-drop-target'); if (event.dataTransfer?.files.length) addAttachments(event.dataTransfer.files); });
        document.getElementById('message-input').addEventListener('paste', event => { const files = [...(event.clipboardData?.files || [])]; if (files.length) { event.preventDefault(); addAttachments(files); } });
    }

    function setupDialogEvents() {
        document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => app.ui.closeDialog(button.closest('dialog'))));
        document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) app.ui.closeDialog(dialog); }));
        document.querySelectorAll('[data-settings-tab]').forEach(button => button.addEventListener('click', () => app.ui.activateTab(button.dataset.settingsTab)));
        document.getElementById('default-temperature').addEventListener('input', event => { document.getElementById('temperature-value').value = event.target.value; });
        document.getElementById('save-settings').addEventListener('click', app.ui.saveSettings);
        document.getElementById('add-provider').addEventListener('click', () => app.ui.openProviderEditor());
        document.getElementById('provider-type').addEventListener('change', () => app.ui.applyProviderTemplate(true));
        document.getElementById('save-provider').addEventListener('click', app.ui.saveProvider);
        document.getElementById('toggle-api-key').addEventListener('click', () => { const field = document.getElementById('provider-api-key'); field.type = field.type === 'password' ? 'text' : 'password'; });
        document.getElementById('add-agent').addEventListener('click', () => app.ui.openAgentEditor());
        document.getElementById('save-agent').addEventListener('click', app.ui.saveAgent);
        document.getElementById('restore-default-agents').addEventListener('click', () => {
            if (app.state.agents.length && !global.confirm('Substituir todos os agentes pelos exemplos iniciais?')) return;
            app.state.agents = app.agents.createDefaults();
            app.state.settings.selectedAgents = [];
            app.store.scheduleSave();
            app.ui.renderAgents();
            app.ui.renderWorkflow();
        });
        document.getElementById('export-agents').addEventListener('click', () => app.agents.exportAll());
        document.getElementById('import-agents').addEventListener('click', () => document.getElementById('agent-import-input').click());
        document.getElementById('agent-import-input').addEventListener('change', async event => {
            try {
                const added = await app.agents.importFile(event.target.files[0]);
                if (added?.length) { app.ui.renderAgents(); app.ui.renderWorkflow(); app.ui.toast(`${added.length} agente${added.length > 1 ? 's' : ''} importado${added.length > 1 ? 's' : ''}.`, 'success'); }
            } catch (error) { app.ui.toast(error.message, 'error'); }
            event.target.value = '';
        });
        document.getElementById('export-providers').addEventListener('click', () => {
            const payload = { format: 'chatui-providers', version: app.config.version, exportedAt: new Date().toISOString(), profiles: app.state.profiles };
            app.utils.download(`chatui-providers-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
            app.ui.toast('Provedores exportados.', 'success');
        });
        document.getElementById('import-providers').addEventListener('click', () => document.getElementById('provider-import-input').click());
        document.getElementById('provider-import-input').addEventListener('change', async event => {
            try {
                const added = await importProviders(event.target.files[0]);
                if (added?.length) { app.ui.renderProviders(); app.ui.updateModelSelectors(); app.ui.toast(`${added.length} provedor${added.length > 1 ? 'es' : ''} importado${added.length > 1 ? 'es' : ''}.`, 'success'); }
            } catch (error) { app.ui.toast(error.message, 'error'); }
            event.target.value = '';
        });
        document.getElementById('save-conversation-prompt').addEventListener('click', () => { const conversation = app.ui.currentConversation(); if (!conversation) return; conversation.systemPrompt = document.getElementById('conversation-prompt').value.trim(); conversation.skillIds = app.skills.checkedValues('conversation-skills'); app.store.scheduleSave(); app.ui.closeDialog('prompt-dialog'); app.ui.toast('Instruções e skills da conversa salvas.', 'success'); });
        document.getElementById('insert-tool-result').addEventListener('click', () => { const result = app.tools.result(); if (!result) { app.ui.toast('Execute uma ferramenta primeiro.', 'error'); return; } const input = document.getElementById('message-input'); input.value += `${input.value ? '\n\n' : ''}${result}`; resizeComposer(); app.ui.closeDialog('tools-dialog'); input.focus(); });
        document.getElementById('export-backup').addEventListener('click', () => exportBackup(document.getElementById('include-secrets').checked));
        document.getElementById('import-backup').addEventListener('click', () => document.getElementById('backup-input').click());
        document.getElementById('backup-input').addEventListener('change', async event => { await importBackup(event.target.files[0]); event.target.value = ''; });
        document.getElementById('clear-all-data').addEventListener('click', async () => { if (!global.confirm('Apagar todas as conversas, provedores, agentes e chaves? Esta ação não pode ser desfeita.')) return; await app.store.clearAll(); app.runtime.attachments = []; app.ui.fullRender(); app.ui.populateSettings(); app.ui.toast('Todos os dados foram apagados.'); });
    }

    function setupKeyboard() {
        document.addEventListener('keydown', event => {
            const key = event.key.toLowerCase();
            const modifier = event.ctrlKey || event.metaKey;
            if (modifier && key === 'k') { event.preventDefault(); app.ui.openCommands(); return; }
            if (modifier && key === 'n') { event.preventDefault(); createConversation(); return; }
            if (event.key === '/' && !modifier && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) && !document.querySelector('dialog[open]')) { event.preventDefault(); document.getElementById('chat-search').focus(); return; }
            if (event.key === 'Escape') { const menu = document.getElementById('conversation-menu'); menu.hidden = true; document.getElementById('conversation-menu-trigger').setAttribute('aria-expanded', 'false'); if (global.innerWidth <= 760) app.ui.toggleSidebar(true); }
        });

        const command = document.getElementById('command-input');
        command.addEventListener('input', () => app.ui.renderCommands(command.value));
        command.addEventListener('keydown', event => {
            if (event.key === 'ArrowDown') { event.preventDefault(); app.ui.moveCommand(1); }
            else if (event.key === 'ArrowUp') { event.preventDefault(); app.ui.moveCommand(-1); }
            else if (event.key === 'Enter') { event.preventDefault(); document.querySelector('.command-item.is-selected')?.click(); }
        });
    }

    function setupMainEvents() {
        document.getElementById('new-chat').addEventListener('click', () => createConversation());
        document.getElementById('chat-search').addEventListener('input', event => app.ui.renderConversations(event.target.value));
        document.getElementById('conversation-list').addEventListener('click', event => { const button = event.target.closest('[data-conversation-id]'); if (button) selectConversation(button.dataset.conversationId); });
        document.getElementById('toggle-sidebar').addEventListener('click', () => app.ui.toggleSidebar());
        document.getElementById('close-sidebar').addEventListener('click', () => app.ui.toggleSidebar(true));
        document.getElementById('sidebar-backdrop').addEventListener('click', () => app.ui.toggleSidebar(true));
        document.getElementById('open-settings').addEventListener('click', () => app.ui.openSettings('providers'));
        document.getElementById('open-agents').addEventListener('click', app.ui.openAgents);
        document.getElementById('open-tools').addEventListener('click', app.tools.open);
        document.getElementById('toggle-theme').addEventListener('click', toggleTheme);
        document.getElementById('open-command-palette').addEventListener('click', app.ui.openCommands);
        document.getElementById('active-model').addEventListener('change', event => { app.state.settings.activeModel = event.target.value; app.store.scheduleSave(); });
        document.getElementById('thinking-mode').addEventListener('change', event => { app.state.settings.thinkingMode = event.target.value; app.store.scheduleSave(); });
        document.getElementById('workflow-mode').addEventListener('change', event => { app.state.settings.workflowMode = event.target.value; if (event.target.value === 'agent') app.state.settings.selectedAgents = app.state.settings.selectedAgents.slice(0, 1); app.store.scheduleSave(); app.ui.renderWorkflow(); });
        document.getElementById('attach-file').addEventListener('click', () => document.getElementById('attachment-input').click());
        document.getElementById('attachment-input').addEventListener('change', async event => { await addAttachments(event.target.files); event.target.value = ''; });
        document.getElementById('send-message').addEventListener('click', sendMessage);
        document.getElementById('stop-generation').addEventListener('click', stopGeneration);
        document.getElementById('message-input').addEventListener('input', resizeComposer);
        document.getElementById('message-input').addEventListener('keydown', event => {
            if (event.key !== 'Enter' || event.isComposing) return;
            const ctrlMode = app.state.settings.sendShortcut === 'ctrl-enter';
            const shouldSend = ctrlMode ? (event.ctrlKey || event.metaKey) : !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
            if (shouldSend) { event.preventDefault(); sendMessage(); }
        });
        document.getElementById('message-scroll').addEventListener('scroll', app.utils.debounce(app.ui.renderScrollButton, 70), { passive: true });
        document.getElementById('scroll-bottom').addEventListener('click', app.ui.scrollBottom);
        document.getElementById('message-list').addEventListener('click', async event => {
            const action = event.target.closest('[data-message-action]');
            if (action) { await messageAction(action.dataset.messageAction, action.dataset.messageId); return; }
            const generated = event.target.closest('[data-generated-file-path]');
            if (generated) {
                try {
                    if (generated.dataset.generatedFileAction === 'zip-ready') app.workspace.exportZip();
                    else { app.workspace.open(); app.workspace.select(generated.dataset.generatedFilePath); }
                } catch (error) { app.ui.toast(error.message, 'error'); }
                return;
            }
            const suggestion = event.target.closest('[data-suggestion]');
            if (!suggestion) return;
            const value = suggestion.dataset.suggestion;
            if (value === '__settings__') app.ui.openSettings('providers');
            else if (value === '__agents__') app.ui.openAgents();
            else if (value === '__tools__') app.tools.open();
            else if (value === '__workspace__') app.workspace.open();
            else { const input = document.getElementById('message-input'); input.value = value; resizeComposer(); input.focus(); }
        });
        document.getElementById('conversation-menu-trigger').addEventListener('click', event => { event.stopPropagation(); const menu = document.getElementById('conversation-menu'); menu.hidden = !menu.hidden; event.currentTarget.setAttribute('aria-expanded', String(!menu.hidden)); });
        document.getElementById('conversation-menu').addEventListener('click', event => { const action = event.target.closest('[data-chat-action]'); if (action) conversationAction(action.dataset.chatAction); });
        document.addEventListener('click', event => { if (!event.target.closest('.topbar-actions')) { document.getElementById('conversation-menu').hidden = true; document.getElementById('conversation-menu-trigger').setAttribute('aria-expanded', 'false'); } });
        global.addEventListener('resize', app.utils.debounce(() => { if (global.innerWidth > 760) document.getElementById('app-shell').classList.remove('is-mobile-open'); app.ui.applyAppearance(); }, 120));
    }

    function registerOfflineSupport() {
        if (!('serviceWorker' in navigator)) return;
        if (global.location.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(global.location.hostname)) return;
        navigator.serviceWorker.register('./service-worker.js').catch(() => { /* PWA é opcional e não bloqueia a versão local. */ });
    }

    async function start() {
        try {
            const loaded = await app.store.initialize();
            app.ui.fullRender();
            setupMainEvents();
            setupDialogEvents();
            app.workspace.bindEvents();
            app.skills.bindEvents();
            setupKeyboard();
            setupSpeech();
            setupDragAndDrop();
            registerOfflineSupport();
            global.addEventListener('pagehide', () => app.store.flush().catch(() => undefined));
            if (loaded.migrated) app.ui.toast('Conversas e provedores da versão anterior foram migrados.', 'success');
        } catch (error) {
            const list = document.getElementById('message-list');
            list.replaceChildren(app.utils.element('p', { className: 'notice notice-warning', text: `Não foi possível iniciar o ChatUI: ${error.message}` }));
        }
    }

    app.controller = Object.freeze({ start, createConversation, selectConversation, sendMessage, generateForConversation, stopGeneration, addAttachments, messageAction, conversationAction, exportConversation, exportBackup, importBackup, toggleTheme, buildContext, runSlashCommand });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
})(window);
