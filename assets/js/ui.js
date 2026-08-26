/* Renderização e configuração da interface; todos os dados externos entram por textContent. */
(function initializeInterface(global) {
    'use strict';

    const app = global.ChatUI;
    const { element, clear, normalizeText, formatTime, relativeGroup, formatBytes, parseModelSelection, makeModelSelection, clamp } = app.utils;
    let generationFrame = 0;
    let commandIndex = 0;

    function toast(message, type) {
        const region = document.getElementById('toast-region');
        const node = element('div', { className: `toast${type ? ` is-${type}` : ''}`, role: type === 'error' ? 'alert' : 'status', text: String(message) });
        region.append(node);
        global.setTimeout(() => node.remove(), type === 'error' ? 5600 : 3400);
    }

    function openDialog(id) {
        const dialog = document.getElementById(id);
        if (!dialog || dialog.open) return;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
    }

    function closeDialog(dialogOrId) {
        const dialog = typeof dialogOrId === 'string' ? document.getElementById(dialogOrId) : dialogOrId;
        if (!dialog) return;
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else dialog.removeAttribute('open');
    }

    function currentConversation() {
        return app.state.conversations.find(conversation => conversation.id === app.state.activeConversationId) || null;
    }

    function modelOptions(select, includeDefault) {
        const previous = select.value;
        clear(select);
        if (includeDefault) select.append(element('option', { value: '', text: 'Usar o modelo ativo' }));
        else if (!app.state.profiles.length) select.append(element('option', { value: '', text: 'Configure um provedor' }));

        app.state.profiles.forEach(profile => {
            const group = element('optgroup', { label: profile.name });
            profile.models.forEach(model => group.append(element('option', { value: makeModelSelection(profile.id, model), text: model })));
            if (profile.models.length) select.append(group);
        });

        const wanted = includeDefault ? previous : app.state.settings.activeModel;
        if ([...select.options].some(option => option.value === wanted)) select.value = wanted;
        else if (!includeDefault && select.options.length) {
            select.selectedIndex = 0;
            app.state.settings.activeModel = select.value;
            app.store.scheduleSave();
        }
    }

    function updateModelSelectors() {
        modelOptions(document.getElementById('active-model'), false);
        modelOptions(document.getElementById('agent-model'), true);
        document.getElementById('active-model').disabled = !app.state.profiles.some(profile => profile.models.length);
    }

    function renderConversations(filter) {
        const container = clear(document.getElementById('conversation-list'));
        const heading = document.getElementById('conversation-title');
        if (heading) heading.textContent = currentConversation()?.title || 'Nova conversa';
        const search = normalizeText(filter === undefined ? document.getElementById('chat-search').value : filter);
        const conversations = app.state.conversations.filter(conversation => !search || normalizeText(conversation.title).includes(search) || conversation.messages.some(message => normalizeText(message.content).includes(search))).sort((first, second) => Number(second.pinned) - Number(first.pinned) || second.updatedAt - first.updatedAt);

        if (!conversations.length) { container.append(element('p', { className: 'conversation-empty', text: search ? 'Nenhuma conversa encontrada.' : 'Suas conversas aparecem aqui.' })); return; }

        let previousGroup = '';
        conversations.forEach(conversation => {
            const group = conversation.pinned ? 'Fixadas' : relativeGroup(conversation.updatedAt);
            if (group !== previousGroup) { container.append(element('h2', { className: 'conversation-group-title', text: group })); previousGroup = group; }
            const button = element('button', { className: `conversation-item${conversation.id === app.state.activeConversationId ? ' is-active' : ''}`, type: 'button', title: conversation.title, dataset: { conversationId: conversation.id }, 'aria-current': conversation.id === app.state.activeConversationId ? 'page' : null });
            const latest = conversation.messages.at(-1);
            const preview = latest ? String(latest.content || '').replace(/\s+/g, ' ').slice(0, 78) : 'Comece uma nova conversa';
            const avatar = element('span', { className: 'conversation-avatar', 'aria-hidden': 'true', text: conversation.pinned ? '⌁' : conversation.title.trim().charAt(0).toUpperCase() || 'C' });
            const copy = element('span', { className: 'conversation-item-copy' }, element('span', { className: 'conversation-item-title', text: conversation.title }), element('span', { className: 'conversation-item-preview', text: preview }));
            const metadata = element('span', { className: 'conversation-item-meta' }, element('span', { className: 'conversation-item-time', text: formatTime(conversation.updatedAt) }));
            if (conversation.messages.length) metadata.append(element('span', { className: 'conversation-item-count', text: String(conversation.messages.length) }));
            button.append(avatar, copy, metadata);
            container.append(button);
        });
    }

    function welcome() {
        const wrapper = element('section', { className: 'welcome' });
        wrapper.append(element('span', { className: 'welcome-badge', text: 'Privado · Sem instalação · Sem dependências' }), element('h1', { text: 'Seu chat. Seus modelos. Suas regras.' }), element('p', { text: app.state.profiles.length ? 'Escolha um modelo no topo, alterne durante a conversa e combine agentes especialistas quando precisar.' : 'Configure uma API uma única vez e converse com modelos diferentes no mesmo histórico.' }));
        const cards = element('div', { className: 'suggestion-grid' });
        const suggestions = app.state.profiles.length ? [
            ['Escrever e melhorar', 'Revisar textos, mensagens e documentos.', 'Revise o texto abaixo e sugira melhorias objetivas:\n\n'],
            ['Programar', 'Criar e revisar código com segurança.', 'Ajude-me a desenvolver uma solução simples, segura e funcional para:\n\n'],
            ['Analisar uma decisão', 'Comparar alternativas e organizar ideias.', 'Compare as opções a seguir, considerando vantagens, limitações e riscos:\n\n'],
            ['Usar especialistas', 'Combine agentes com modelos diferentes.', '__agents__']
        ] : [
            ['Configurar uma API', 'OpenCode Go, OpenRouter, OpenAI, Gemini e outros.', '__settings__'],
            ['Explorar ferramentas', `${app.tools.registry.length} utilitários executados no navegador.`, '__tools__'],
            ['Conhecer os agentes', 'Crie especialistas e orquestre tarefas.', '__agents__'],
            ['Criar arquivos e projetos', 'Pastas, arquivos, versões e download ZIP.', '__workspace__']
        ];

        suggestions.forEach(([title, description, action]) => {
            const button = element('button', { className: 'suggestion-card', type: 'button', dataset: { suggestion: action } });
            button.append(element('strong', { text: title }), element('span', { text: description }));
            cards.append(button);
        });

        wrapper.append(cards);
        return wrapper;
    }

    function messageAttachments(message) {
        if (!message.attachments?.length) return null;
        const wrapper = element('div', { className: 'message-attachments' });
        message.attachments.forEach(attachment => {
            if (attachment.dataUrl) wrapper.append(element('img', { className: 'message-image', src: attachment.dataUrl, alt: `Imagem anexada: ${attachment.name}`, loading: 'lazy' }));
            else wrapper.append(element('span', { className: 'message-file', text: `${attachment.name} · ${formatBytes(attachment.size)}` }));
        });
        return wrapper;
    }

    function actionButton(label, action, messageId, title) {
        return element('button', { className: 'message-action', type: 'button', text: label, title: title || label, dataset: { messageAction: action, messageId } });
    }

    function traceElement(traces) {
        if (!traces?.length) return null;
        const details = element('details', { className: 'agent-trace' });
        details.append(element('summary', { text: `${traces.length} ${traces.length === 1 ? 'etapa executada' : 'etapas executadas'}` }));
        traces.forEach(trace => {
            const step = element('div', { className: 'agent-trace-step' });
            step.append(element('strong', { text: `${trace.name}${trace.role ? ` · ${trace.role}` : ''}${trace.model ? ` · ${trace.model}` : ''}` }), element('p', { text: trace.content || '' }));
            details.append(step);
        });
        return details;
    }

    function generatedFilesElement(message) {
        if (!message.generatedFiles?.length) return null;
        const wrapper = element('section', { className: 'generated-files', 'aria-label': 'Arquivos gerados' });
        message.generatedFiles.forEach(file => {
            const card = element('button', { className: 'generated-file-card', type: 'button', title: file.path, dataset: { generatedFilePath: file.path, generatedFileAction: file.action || 'write' } });
            card.append(element('span', { className: 'generated-file-icon', 'aria-hidden': 'true', text: file.action === 'zip-ready' ? '▣' : '◫' }), element('span', { className: 'generated-file-name', text: file.path }), element('span', { className: 'generated-file-open', text: file.action === 'zip-ready' ? 'Baixar ZIP' : 'Abrir' }));
            wrapper.append(card);
        });
        return wrapper;
    }

    function reasoningElement(summary) {
        if (!summary) return null;
        const details = element('details', { className: 'reasoning-block' });
        details.append(element('summary', { text: 'Ver raciocínio do modelo' }));
        details.append(element('div', { className: 'reasoning-content', text: summary }));
        return details;
    }

    function renderMessage(message) {
        const roleClass = message.role === 'user' ? 'is-user' : message.role === 'system' ? 'is-system' : 'is-assistant';
        const article = element('article', { className: `message ${roleClass}${message.isError ? ' is-error' : ''}`, dataset: { messageId: message.id } });
        const heading = element('header', { className: 'message-heading' });
        const author = message.role === 'user' ? 'Você' : message.role === 'system' ? 'Aviso' : message.providerName || 'Assistente';
        heading.append(element('span', { className: 'message-avatar', 'aria-hidden': 'true', text: message.role === 'user' ? 'V' : message.role === 'system' ? '!' : author.charAt(0).toUpperCase() }), element('span', { className: 'message-author', text: author }));
        if (message.model) heading.append(element('span', { className: 'message-model', title: message.model, text: message.model }));
        if (message.createdAt) heading.append(element('time', { className: 'message-time', datetime: new Date(message.createdAt).toISOString(), text: formatTime(message.createdAt) }));

        const content = element('div', { className: 'message-content markdown-content' });
        const attachments = messageAttachments(message);
        if (attachments) content.append(attachments);
        content.append(app.markdown.render(message.content));
        article.append(heading, content);

        const generated = generatedFilesElement(message);
        if (generated) article.append(generated);
        const reasoning = reasoningElement(message.reasoningSummary);
        if (reasoning) article.append(reasoning);

        const trace = traceElement(message.traces);
        if (trace) article.append(trace);

        if (message.role !== 'system') {
            const footer = element('footer', { className: 'message-footer' });
            footer.append(actionButton('Copiar', 'copy', message.id));
            if (message.role === 'user') {
                footer.append(actionButton('Editar', 'edit', message.id));
                footer.append(actionButton('Reenviar', 'resend', message.id, 'Reenviar a partir desta mensagem'));
            }
            if (message.role === 'assistant') {
                footer.append(actionButton('Refazer', 'regenerate', message.id));
                if ('speechSynthesis' in global) footer.append(actionButton('Ouvir', 'speak', message.id));
            }
            footer.append(actionButton('Excluir', 'delete', message.id));
            if (message.usage) {
                const total = message.usage.input + message.usage.output;
                footer.append(element('span', { className: 'message-usage', title: `${message.usage.input} entrada · ${message.usage.output} saída`, text: `${message.usage.estimated ? '~' : ''}${total.toLocaleString('pt-BR')} tokens` }));
            }
            article.append(footer);
        }

        return article;
    }

    function generationElement() {
        const generation = app.runtime.generation;
        if (!generation) return null;
        const article = element('article', { className: 'message is-assistant', id: 'generation-message' });
        const heading = element('header', { className: 'message-heading' }, element('span', { className: 'message-avatar', 'aria-hidden': 'true', text: 'A' }), element('span', { className: 'message-author', text: generation.providerName || 'Assistente' }), element('span', { className: 'message-model', text: generation.model || '' }));
        const content = element('div', { className: 'message-content markdown-content', id: 'generation-content' });
        if (generation.text) content.append(app.markdown.render(generation.text));
        else content.append(element('span', { className: 'generation-status', id: 'generation-status' }, element('span', { className: 'generation-dot' }), document.createTextNode(generation.status || 'Preparando resposta…')));
        article.append(heading, content);
        return article;
    }

    function renderMessages(keepScroll) {
        const container = clear(document.getElementById('message-list'));
        const conversation = currentConversation();
        if (!conversation || !conversation.messages.length) container.append(welcome());
        else conversation.messages.forEach(message => container.append(renderMessage(message)));
        if (app.runtime.generation?.conversationId === conversation?.id) container.append(generationElement());
        if (!keepScroll) scrollBottom();
        renderScrollButton();
    }

    function setGenerationStatus(status) {
        if (!app.runtime.generation) return;
        app.runtime.generation.status = status;
        const node = document.getElementById('generation-status');
        if (node) { clear(node); node.append(element('span', { className: 'generation-dot' }), document.createTextNode(status)); }
    }

    function updateGeneration(text, reset) {
        const generation = app.runtime.generation;
        if (!generation) return;
        generation.text = reset ? '' : String(text);
        if (generationFrame) return;
        generationFrame = global.requestAnimationFrame(() => {
            generationFrame = 0;
            const content = document.getElementById('generation-content');
            if (!content || !app.runtime.generation) return;
            clear(content);
            if (app.runtime.generation.text) content.append(app.markdown.render(app.runtime.generation.text));
            else content.append(element('span', { className: 'generation-status', id: 'generation-status' }, element('span', { className: 'generation-dot' }), document.createTextNode(app.runtime.generation.status || 'Processando…')));
            const scroll = document.getElementById('message-scroll');
            if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 180) scrollBottom();
        });
    }

    function scrollBottom() {
        const scroll = document.getElementById('message-scroll');
        global.requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
    }

    function renderScrollButton() {
        const scroll = document.getElementById('message-scroll');
        document.getElementById('scroll-bottom').hidden = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 260;
    }

    function applyAppearance() {
        const settings = app.state.settings;
        const systemDark = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.dataset.theme = settings.theme === 'system' ? systemDark ? 'dark' : 'light' : settings.theme;
        document.documentElement.dataset.fontSize = settings.fontSize;
        document.documentElement.dataset.reduceMotion = String(settings.reduceMotion);
        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) themeColor.content = document.documentElement.dataset.theme === 'light' ? '#f6f7fa' : '#111318';
        if (global.innerWidth > 760) document.getElementById('app-shell').classList.toggle('is-collapsed', settings.sidebarCollapsed);
    }

    function toggleSidebar(forceClose) {
        const shell = document.getElementById('app-shell');
        if (global.innerWidth <= 760) { shell.classList.toggle('is-mobile-open', forceClose ? false : !shell.classList.contains('is-mobile-open')); return; }
        app.state.settings.sidebarCollapsed = !app.state.settings.sidebarCollapsed;
        shell.classList.toggle('is-collapsed', app.state.settings.sidebarCollapsed);
        app.store.scheduleSave();
    }

    function renderAttachmentList() {
        const container = clear(document.getElementById('attachment-list'));
        app.runtime.attachments.forEach(file => {
            const chip = element('div', { className: 'attachment-chip' });
            chip.append(element('span', { text: `${file.name} · ${formatBytes(file.size)}` }));
            const button = element('button', { type: 'button', 'aria-label': `Remover ${file.name}`, text: '✕' });
            button.addEventListener('click', () => { app.runtime.attachments = app.runtime.attachments.filter(item => item.id !== file.id); renderAttachmentList(); });
            chip.append(button);
            container.append(chip);
        });
    }

    function renderWorkflow() {
        const container = clear(document.getElementById('workflow-agents'));
        const mode = app.state.settings.workflowMode;
        container.hidden = mode === 'direct';
        if (mode === 'direct') return;
        if (!app.state.agents.length) {
            const button = element('button', { className: 'button button-secondary button-small', type: 'button', text: 'Criar um agente' });
            button.addEventListener('click', openAgents);
            container.append(button);
            return;
        }

        app.state.agents.forEach(agent => {
            const input = element('input', { type: mode === 'agent' ? 'radio' : 'checkbox', name: 'workflow-agent', value: agent.id, checked: app.state.settings.selectedAgents.includes(agent.id) });
            input.addEventListener('change', () => {
                if (mode === 'agent') app.state.settings.selectedAgents = [agent.id];
                else if (input.checked) app.state.settings.selectedAgents = [...new Set([...app.state.settings.selectedAgents, agent.id])].slice(0, app.config.maxAgentCount);
                else app.state.settings.selectedAgents = app.state.settings.selectedAgents.filter(id => id !== agent.id);
                app.store.scheduleSave();
                renderWorkflow();
            });
            container.append(element('label', { className: 'agent-choice', title: agent.role }, input, document.createTextNode(agent.name)));
        });
    }

    function populateSettings() {
        const settings = app.state.settings;
        document.getElementById('default-system-prompt').value = settings.systemPrompt;
        document.getElementById('default-temperature').value = String(settings.temperature);
        document.getElementById('temperature-value').value = String(settings.temperature);
        document.getElementById('max-tokens').value = String(settings.maxTokens);
        document.getElementById('context-window').value = String(settings.contextWindow);
        document.getElementById('enable-streaming').checked = settings.streaming;
        document.getElementById('enable-auto-tools').checked = settings.autoTools;
        document.getElementById('enable-native-reasoning').checked = settings.nativeReasoning;
        document.getElementById('theme-setting').value = settings.theme;
        document.getElementById('font-size-setting').value = settings.fontSize;
        document.getElementById('send-shortcut').value = settings.sendShortcut;
        document.getElementById('reduce-motion').checked = settings.reduceMotion;
        const count = app.state.conversations.reduce((total, conversation) => total + conversation.messages.length, 0);
        const files = app.state.conversations.reduce((total, conversation) => total + (conversation.workspace?.entries.filter(item => item.type === 'file').length || 0), 0);
        document.getElementById('storage-summary').textContent = `${app.state.conversations.length} conversas · ${count} mensagens · ${files} arquivos · ${app.state.profiles.length} provedores · ${app.state.agents.length} agentes · ${app.state.skills.length} skills`;
        renderProviders();
    }

    function saveSettings() {
        const settings = app.state.settings;
        settings.systemPrompt = document.getElementById('default-system-prompt').value.trim() || app.config.defaultSettings.systemPrompt;
        settings.temperature = clamp(document.getElementById('default-temperature').value, 0, 2, .7);
        settings.maxTokens = clamp(document.getElementById('max-tokens').value, 128, 131072, 4096);
        settings.contextWindow = clamp(document.getElementById('context-window').value, 2, 500, 40);
        settings.streaming = document.getElementById('enable-streaming').checked;
        settings.autoTools = document.getElementById('enable-auto-tools').checked;
        settings.nativeReasoning = document.getElementById('enable-native-reasoning').checked;
        settings.theme = document.getElementById('theme-setting').value;
        settings.fontSize = document.getElementById('font-size-setting').value;
        settings.sendShortcut = document.getElementById('send-shortcut').value;
        settings.reduceMotion = document.getElementById('reduce-motion').checked;
        applyAppearance();
        app.store.scheduleSave();
        closeDialog('settings-dialog');
        toast('Configurações salvas.', 'success');
    }

    function openSettings(tab) {
        populateSettings();
        activateTab(tab || 'providers');
        openDialog('settings-dialog');
    }

    function activateTab(name) {
        document.querySelectorAll('[data-settings-tab]').forEach(button => { const active = button.dataset.settingsTab === name; button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); });
        document.querySelectorAll('[data-settings-panel]').forEach(panel => { const active = panel.dataset.settingsPanel === name; panel.hidden = !active; panel.classList.toggle('is-active', active); });
    }

    function renderProviders() {
        const list = clear(document.getElementById('provider-list'));
        if (!app.state.profiles.length) { list.append(element('div', { className: 'empty-card', text: 'Adicione uma API para escolher modelos em qualquer conversa.' })); return; }

        app.state.profiles.forEach(profile => {
            const card = element('div', { className: 'entity-card' });
            const copy = element('div', { className: 'entity-copy' }, element('h3', { text: profile.name }), element('p', { text: profile.endpoint }));
            const tags = element('div', { className: 'entity-tags' });
            tags.append(element('span', { className: 'entity-tag', text: `${profile.models.length} ${profile.models.length === 1 ? 'modelo' : 'modelos'}` }));
            tags.append(element('span', { className: 'entity-tag', text: profile.protocol === 'auto' ? 'Protocolo automático' : profile.protocol }));
            tags.append(element('span', { className: 'entity-tag', text: app.store.getSecret(profile.id) ? profile.rememberKey ? 'Chave persistente' : 'Chave nesta sessão' : 'Sem chave' }));
            copy.append(tags);
            const edit = element('button', { className: 'icon-button', type: 'button', title: 'Editar provedor', 'aria-label': `Editar ${profile.name}`, text: '✎' });
            const download = element('button', { className: 'icon-button', type: 'button', title: 'Exportar provedor', 'aria-label': `Exportar ${profile.name}`, text: '↓' });
            const remove = element('button', { className: 'icon-button danger-text', type: 'button', title: 'Excluir provedor', 'aria-label': `Excluir ${profile.name}`, text: '✕' });
            edit.addEventListener('click', () => openProviderEditor(profile.id));
            download.addEventListener('click', () => {
                const payload = { format: 'chatui-provider', version: app.config.version, exportedAt: new Date().toISOString(), profile: { ...profile } };
                app.utils.download(`${app.utils.slug(profile.name)}-provider.json`, JSON.stringify(payload, null, 2), 'application/json');
            });
            remove.addEventListener('click', () => deleteProvider(profile.id));
            card.append(copy, element('div', { className: 'entity-actions' }, edit, download, remove));
            list.append(card);
        });
    }

    function applyProviderTemplate(replaceName) {
        const type = document.getElementById('provider-type').value;
        const template = app.config.providerTemplates[type];
        const name = document.getElementById('provider-name');
        const endpoint = document.getElementById('provider-endpoint');
        const models = document.getElementById('provider-models');
        if (replaceName || !name.value.trim()) name.value = template.name;
        endpoint.value = template.endpoint;
        models.value = template.models.join('\n');
        document.getElementById('provider-protocol').value = template.adapter || 'openai';
    }

    function openProviderEditor(id) {
        const profile = id ? app.providers.findProfile(id) : null;
        document.getElementById('provider-form').reset();
        document.getElementById('provider-id').value = profile?.id || '';
        document.getElementById('provider-dialog-title').textContent = profile ? 'Editar provedor' : 'Adicionar provedor';
        if (profile) {
            document.getElementById('provider-type').value = profile.type;
            document.getElementById('provider-name').value = profile.name;
            document.getElementById('provider-endpoint').value = profile.endpoint;
            document.getElementById('provider-models').value = profile.models.map(model => profile.modelProtocols?.[model] ? `${model} | ${profile.modelProtocols[model]}` : model).join('\n');
            document.getElementById('provider-protocol').value = profile.protocol || app.config.providerTemplates[profile.type].adapter || 'openai';
            document.getElementById('provider-api-key').value = app.store.getSecret(profile.id);
            document.getElementById('provider-remember-key').checked = profile.rememberKey;
            document.getElementById('provider-headers').value = Object.keys(profile.headers).length ? JSON.stringify(profile.headers, null, 2) : '';
        } else applyProviderTemplate(true);
        document.getElementById('provider-api-key').type = 'password';
        openDialog('provider-dialog');
    }

    function saveProvider() {
        const id = document.getElementById('provider-id').value || app.utils.createId('provider');
        const type = document.getElementById('provider-type').value;
        const name = document.getElementById('provider-name').value.trim();
        const endpoint = document.getElementById('provider-endpoint').value.trim();
        const configuredLines = document.getElementById('provider-models').value.split(/[\n,]/).map(model => model.trim()).filter(Boolean);
        const models = [];
        const modelProtocols = {};
        for (const line of configuredLines) {
            const [rawModel, rawProtocol] = line.split('|').map(value => value.trim());
            if (!rawModel || rawModel.length > 200) { toast('Existe um identificador de modelo inválido.', 'error'); return; }
            if (rawProtocol && !['openai', 'anthropic', 'responses'].includes(rawProtocol)) { toast(`Protocolo inválido para ${rawModel}. Use openai, anthropic ou responses.`, 'error'); return; }
            if (!models.includes(rawModel)) models.push(rawModel);
            if (rawProtocol) modelProtocols[rawModel] = rawProtocol;
        }
        const protocol = document.getElementById('provider-protocol').value;
        const secret = document.getElementById('provider-api-key').value.trim();
        const rememberKey = document.getElementById('provider-remember-key').checked;
        const headerText = document.getElementById('provider-headers').value.trim();
        let headers = {};

        if (!name) { toast('Informe um nome para o provedor.', 'error'); return; }
        if (!app.utils.validateUrl(endpoint)) { toast('Informe um endpoint HTTP ou HTTPS válido.', 'error'); return; }
        if (!models.length) { toast('Informe pelo menos um modelo.', 'error'); return; }
        if (!secret && !['custom', 'ollama'].includes(type)) { toast('Informe a chave de API deste provedor.', 'error'); return; }
        if (headerText) {
            headers = app.utils.safeJsonParse(headerText, null);
            if (!headers || typeof headers !== 'object' || Array.isArray(headers)) { toast('Os cabeçalhos precisam formar um objeto JSON válido.', 'error'); return; }
            const normalized = app.store.normalizeHeaders(headers);
            if (Object.keys(normalized).length !== Object.keys(headers).length) { toast('Há cabeçalhos proibidos ou inválidos. Chaves devem ficar no campo de API.', 'error'); return; }
            headers = normalized;
        }

        const previous = app.providers.findProfile(id);
        const profile = app.store.normalizeProfile({ id, type, name, endpoint, models, protocol, modelProtocols, headers, rememberKey, createdAt: previous?.createdAt || Date.now() });
        if (previous) app.state.profiles = app.state.profiles.map(item => item.id === id ? profile : item);
        else app.state.profiles.push(profile);
        app.store.setSecret(id, secret, rememberKey);
        const current = parseModelSelection(app.state.settings.activeModel);
        if (!current || current.profileId === id && !models.includes(current.model)) app.state.settings.activeModel = makeModelSelection(id, models[0]);
        app.store.scheduleSave();
        updateModelSelectors();
        renderProviders();
        renderMessages(true);
        closeDialog('provider-dialog');
        toast(`${name} configurado.`, 'success');
    }

    function deleteProvider(id) {
        const profile = app.providers.findProfile(id);
        if (!profile || !global.confirm(`Excluir o provedor "${profile.name}"? O histórico das conversas será mantido.`)) return;
        app.state.profiles = app.state.profiles.filter(item => item.id !== id);
        app.state.agents.forEach(agent => { if (parseModelSelection(agent.modelSelection)?.profileId === id) agent.modelSelection = ''; });
        if (parseModelSelection(app.state.settings.activeModel)?.profileId === id) app.state.settings.activeModel = '';
        app.store.setSecret(id, '', false);
        updateModelSelectors();
        renderProviders();
        app.store.scheduleSave();
        toast('Provedor excluído.');
    }

    function renderAgents() {
        const list = clear(document.getElementById('agent-list'));
        if (!app.state.agents.length) { list.append(element('div', { className: 'empty-card', text: 'Crie agentes para combinar perspectivas e modelos.' })); return; }

        app.state.agents.forEach(agent => {
            const selection = parseModelSelection(agent.modelSelection);
            const modelLabel = selection ? `${app.providers.findProfile(selection.profileId)?.name || 'Provedor removido'} · ${selection.model}` : 'Modelo ativo';
            const copy = element('div', { className: 'entity-copy' }, element('h3', { text: agent.name }), element('p', { text: agent.role || 'Agente personalizado' }), element('div', { className: 'entity-tags' }, element('span', { className: 'entity-tag', text: modelLabel }), element('span', { className: 'entity-tag', text: agent.allowTools ? 'Ferramentas permitidas' : 'Sem ferramentas' }), element('span', { className: 'entity-tag', text: `${(agent.skillIds || []).length} skills` })));
            const edit = element('button', { className: 'icon-button', type: 'button', text: '✎', 'aria-label': `Editar ${agent.name}` });
            const download = element('button', { className: 'icon-button', type: 'button', text: '↓', 'aria-label': `Exportar ${agent.name}` });
            const remove = element('button', { className: 'icon-button danger-text', type: 'button', text: '✕', 'aria-label': `Excluir ${agent.name}` });
            edit.addEventListener('click', () => openAgentEditor(agent.id));
            download.addEventListener('click', () => app.agents.exportAgent(agent));
            remove.addEventListener('click', () => {
                if (!global.confirm(`Excluir o agente "${agent.name}"?`)) return;
                app.state.agents = app.state.agents.filter(item => item.id !== agent.id);
                app.state.settings.selectedAgents = app.state.settings.selectedAgents.filter(item => item !== agent.id);
                app.store.scheduleSave();
                renderAgents();
                renderWorkflow();
            });
            list.append(element('div', { className: 'entity-card' }, copy, element('div', { className: 'entity-actions' }, edit, download, remove)));
        });
    }

    function openAgents() { renderAgents(); openDialog('agents-dialog'); }

    function openAgentEditor(id) {
        const agent = id ? app.state.agents.find(item => item.id === id) : null;
        document.getElementById('agent-form').reset();
        updateModelSelectors();
        document.getElementById('agent-id').value = agent?.id || '';
        document.getElementById('agent-editor-title').textContent = agent ? 'Editar agente' : 'Criar agente';
        document.getElementById('agent-name').value = agent?.name || '';
        document.getElementById('agent-role').value = agent?.role || '';
        document.getElementById('agent-prompt').value = agent?.prompt || '';
        document.getElementById('agent-model').value = agent?.modelSelection || '';
        document.getElementById('agent-include-history').checked = agent?.includeHistory !== false;
        document.getElementById('agent-allow-tools').checked = agent?.allowTools !== false;
        app.skills.skillChecklist('agent-skills', agent?.skillIds || []);
        openDialog('agent-editor-dialog');
    }

    function saveAgent() {
        const id = document.getElementById('agent-id').value || app.utils.createId('agent');
        const name = document.getElementById('agent-name').value.trim();
        const prompt = document.getElementById('agent-prompt').value.trim();
        if (!name || !prompt) { toast('Informe o nome e as instruções do agente.', 'error'); return; }
        const agent = app.store.normalizeAgent({ id, name, role: document.getElementById('agent-role').value.trim(), prompt, modelSelection: document.getElementById('agent-model').value, includeHistory: document.getElementById('agent-include-history').checked, allowTools: document.getElementById('agent-allow-tools').checked, skillIds: app.skills.checkedValues('agent-skills') });
        if (app.state.agents.some(item => item.id === id)) app.state.agents = app.state.agents.map(item => item.id === id ? agent : item);
        else app.state.agents.push(agent);
        app.store.scheduleSave();
        renderAgents();
        renderWorkflow();
        closeDialog('agent-editor-dialog');
        toast(`Agente ${name} salvo.`, 'success');
    }

    function openPrompt() {
        const conversation = currentConversation();
        if (!conversation) { toast('Crie uma conversa primeiro.', 'error'); return; }
        document.getElementById('conversation-prompt').value = conversation.systemPrompt || '';
        app.skills.renderTemplates();
        app.skills.skillChecklist('conversation-skills', conversation.skillIds || []);
        openDialog('prompt-dialog');
    }

    function renderCommands(filter) {
        const container = clear(document.getElementById('command-results'));
        const search = normalizeText(filter || '');
        const actions = [
            { label: 'Nova conversa', detail: 'Ctrl + N', run: () => app.controller.createConversation() },
            { label: 'Configurar provedores', detail: 'APIs e modelos', run: () => openSettings('providers') },
            { label: 'Abrir agentes', detail: 'Especialistas', run: openAgents },
            { label: 'Abrir skills', detail: 'Instruções reutilizáveis', run: () => app.skills.open() },
            { label: 'Abrir arquivos do projeto', detail: 'Pastas, versões e ZIP', run: () => app.workspace.open() },
            { label: 'Abrir ferramentas', detail: 'Utilitários locais', run: () => app.tools.open() },
            { label: 'Alternar tema', detail: 'Claro ou escuro', run: () => app.controller.toggleTheme() },
            { label: 'Exportar backup', detail: 'Sem chaves por padrão', run: () => app.controller.exportBackup(false) }
        ];
        app.state.conversations.slice().sort((first, second) => second.updatedAt - first.updatedAt).slice(0, 30).forEach(conversation => actions.push({ label: conversation.title, detail: 'Conversa', run: () => app.controller.selectConversation(conversation.id) }));
        const matched = actions.filter(item => !search || normalizeText(`${item.label} ${item.detail}`).includes(search)).slice(0, 12);
        commandIndex = Math.min(commandIndex, Math.max(0, matched.length - 1));
        matched.forEach((action, index) => {
            const button = element('button', { className: `command-item${index === commandIndex ? ' is-selected' : ''}`, type: 'button', role: 'option', 'aria-selected': String(index === commandIndex) }, element('span', { text: action.label }), element('small', { text: action.detail }));
            button.addEventListener('click', () => { closeDialog('command-dialog'); action.run(); });
            container.append(button);
        });
        if (!matched.length) container.append(element('p', { className: 'conversation-empty', text: 'Nenhum comando encontrado.' }));
    }

    function openCommands() {
        commandIndex = 0;
        const input = document.getElementById('command-input');
        input.value = '';
        renderCommands('');
        openDialog('command-dialog');
        global.setTimeout(() => input.focus(), 20);
    }

    function moveCommand(direction) {
        const count = document.querySelectorAll('.command-item').length;
        if (!count) return;
        commandIndex = (commandIndex + direction + count) % count;
        renderCommands(document.getElementById('command-input').value);
    }

    function fullRender() {
        applyAppearance();
        updateModelSelectors();
        renderConversations();
        renderMessages();
        document.getElementById('thinking-mode').value = app.state.settings.thinkingMode;
        document.getElementById('workflow-mode').value = app.state.settings.workflowMode;
        renderWorkflow();
        renderAttachmentList();
        app.workspace.render();
    }

    app.ui = Object.freeze({ toast, openDialog, closeDialog, currentConversation, updateModelSelectors, renderConversations, renderMessages, renderMessage, setGenerationStatus, updateGeneration, scrollBottom, renderScrollButton, applyAppearance, toggleSidebar, renderAttachmentList, renderWorkflow, populateSettings, saveSettings, openSettings, activateTab, renderProviders, applyProviderTemplate, openProviderEditor, saveProvider, deleteProvider, renderAgents, openAgents, openAgentEditor, saveAgent, openPrompt, renderCommands, openCommands, moveCommand, fullRender });
})(window);
