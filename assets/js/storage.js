/* Persistência local, migração progressiva, workspaces, skills e perfis reutilizáveis. */
(function initializeStorage(global) {
    'use strict';

    const app = global.ChatUI;
    const { config, utils } = app;
    let database = null;
    let memoryFallback = null;
    let saveTimer = null;
    let saveChain = Promise.resolve();
    const temporarySecrets = Object.create(null);

    function defaultState() {
        return {
            version: config.version,
            conversations: [],
            profiles: [],
            agents: [],
            skills: [],
            promptTemplates: [],
            settings: { ...config.defaultSettings },
            activeConversationId: null
        };
    }

    function storageRead(storage, key) {
        try { return utils.safeJsonParse(storage.getItem(key), null); }
        catch { return null; }
    }

    function storageWrite(storage, key, value) {
        try { storage.setItem(key, JSON.stringify(value)); return true; }
        catch { return false; }
    }

    function openDatabase() {
        if (!global.indexedDB) return Promise.resolve(null);

        return new Promise(resolve => {
            let resolved = false;
            const finish = value => { if (!resolved) { resolved = true; resolve(value); } };
            const timer = global.setTimeout(() => finish(null), 1800);

            try {
                const request = global.indexedDB.open(config.databaseName, 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains('app')) db.createObjectStore('app');
                };
                request.onsuccess = () => { global.clearTimeout(timer); finish(request.result); };
                request.onerror = () => { global.clearTimeout(timer); finish(null); };
                request.onblocked = () => { global.clearTimeout(timer); finish(null); };
            } catch { global.clearTimeout(timer); finish(null); }
        });
    }

    function databaseOperation(mode, operation) {
        return new Promise((resolve, reject) => {
            try {
                const transaction = database.transaction('app', mode);
                const request = operation(transaction.objectStore('app'));
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error('Falha no armazenamento local.'));
                transaction.onerror = () => reject(transaction.error || new Error('Falha na transação local.'));
            } catch (error) { reject(error); }
        });
    }

    function normalizeAttachment(item) {
        if (!item || typeof item !== 'object') return null;
        const attachment = {
            id: typeof item.id === 'string' ? item.id : utils.createId('attachment'),
            name: String(item.name || 'arquivo').slice(0, 180),
            type: String(item.type || 'text/plain').slice(0, 100),
            size: Math.max(0, Number(item.size) || 0)
        };
        if (typeof item.content === 'string') attachment.content = item.content;
        if (typeof item.dataUrl === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(item.dataUrl)) attachment.dataUrl = item.dataUrl;
        return attachment;
    }

    function normalizeMessage(item) {
        if (!item || typeof item !== 'object') return null;
        const role = ['user', 'assistant', 'system'].includes(item.role) ? item.role : null;
        if (!role || typeof item.content !== 'string') return null;
        return {
            id: typeof item.id === 'string' ? item.id : utils.createId('message'),
            role,
            content: item.content,
            createdAt: Number(item.createdAt || item.timestamp) || Date.now(),
            profileId: typeof item.profileId === 'string' ? item.profileId : '',
            providerName: typeof item.providerName === 'string' ? item.providerName : '',
            model: typeof item.model === 'string' ? item.model : '',
            attachments: Array.isArray(item.attachments) ? item.attachments.map(normalizeAttachment).filter(Boolean) : [],
            usage: item.usage && typeof item.usage === 'object' ? {
                input: Math.max(0, Number(item.usage.input || item.usage.prompt_tokens || item.usage.input_tokens) || 0),
                output: Math.max(0, Number(item.usage.output || item.usage.completion_tokens || item.usage.output_tokens) || 0),
                estimated: Boolean(item.usage.estimated)
            } : null,
            traces: Array.isArray(item.traces) ? item.traces.filter(trace => trace && typeof trace === 'object').map(trace => ({
                name: String(trace.name || 'Etapa'),
                role: String(trace.role || ''),
                model: String(trace.model || ''),
                content: String(trace.content || ''),
                type: String(trace.type || 'agent'),
                filePath: typeof trace.filePath === 'string' ? trace.filePath.slice(0, 512) : ''
            })) : [],
            generatedFiles: Array.isArray(item.generatedFiles) ? item.generatedFiles.filter(file => file && typeof file.path === 'string').slice(0, 100).map(file => ({ path: file.path.slice(0, 512), action: String(file.action || 'write') })) : [],
            reasoningSummary: typeof item.reasoningSummary === 'string' ? item.reasoningSummary.slice(0, 30000) : '',
            isError: Boolean(item.isError)
        };
    }

    function normalizeConversation(item) {
        if (!item || typeof item !== 'object' || (!item.id && !item.name)) return null;
        return {
            id: typeof item.id === 'string' ? item.id : String(item.id || utils.createId('chat')),
            title: String(item.title || item.name || 'Nova conversa').slice(0, 180),
            messages: Array.isArray(item.messages) ? item.messages.map(normalizeMessage).filter(Boolean) : [],
            createdAt: Number(item.createdAt || item.id) || Date.now(),
            updatedAt: Number(item.updatedAt || item.createdAt || item.id) || Date.now(),
            systemPrompt: typeof item.systemPrompt === 'string' ? item.systemPrompt.slice(0, 30000) : '',
            pinned: Boolean(item.pinned),
            skillIds: Array.isArray(item.skillIds) ? [...new Set(item.skillIds.filter(id => typeof id === 'string'))].slice(0, 30) : [],
            workspace: normalizeWorkspace(item.workspace)
        };
    }

    function normalizeWorkspaceEntry(item) {
        if (!item || typeof item !== 'object' || typeof item.path !== 'string') return null;
        const type = item.type === 'folder' ? 'folder' : 'file';
        const original = item.path.trim();
        const path = original.slice(0, 512);
        const parts = path.split('/');
        if (!path || original.length > 512 || path.startsWith('/') || /^[A-Za-z]:/.test(path) || parts.length > 14 || parts.some(part => !part || part === '.' || part === '..' || part.length > 150 || /[<>:"|?*\\\x00-\x1f]/.test(part))) return null;
        const entry = { id: typeof item.id === 'string' ? item.id : utils.createId(type), type, path, createdAt: Number(item.createdAt) || Date.now(), updatedAt: Number(item.updatedAt) || Date.now() };
        if (type === 'file') {
            entry.content = typeof item.content === 'string' ? item.content : '';
            if (new TextEncoder().encode(entry.content).length > config.maxWorkspaceFileBytes) return null;
            entry.versions = Array.isArray(item.versions) ? item.versions.filter(version => version && typeof version.content === 'string' && new TextEncoder().encode(version.content).length <= config.maxWorkspaceFileBytes).slice(-config.maxWorkspaceVersions).map(version => ({ content: version.content, updatedAt: Number(version.updatedAt) || Date.now() })) : [];
        }
        return entry;
    }

    function normalizeWorkspace(value) {
        const candidate = value && typeof value === 'object' ? value : {};
        const normalize = (entries, maximum) => {
            if (!Array.isArray(entries)) return [];
            const found = new Set();
            let bytes = 0;
            return entries.map(normalizeWorkspaceEntry).filter(item => {
                if (!item || found.has(item.path) || found.size >= maximum) return false;
                const size = item.type === 'file' ? new TextEncoder().encode(item.content).length : 0;
                if (bytes + size > config.maxWorkspaceBytes) return false;
                bytes += size;
                found.add(item.path);
                return true;
            });
        };
        return { entries: normalize(candidate.entries, config.maxWorkspaceEntries), trash: normalize(candidate.trash, 200) };
    }

    function normalizeHeaders(headers) {
        if (!headers || typeof headers !== 'object' || Array.isArray(headers)) return {};
        const result = {};

        Object.entries(headers).slice(0, 20).forEach(([name, value]) => {
            if (!/^[A-Za-z0-9-]{1,80}$/.test(name)) return;
            if (/^(authorization|x-api-key|x-goog-api-key|cookie|set-cookie|host|origin|referer|content-length)$/i.test(name)) return;
            if (typeof value !== 'string' || /[\r\n]/.test(value)) return;
            result[name] = value.slice(0, 1000);
        });

        return result;
    }

    function normalizeProfile(item) {
        if (!item || typeof item !== 'object' || !item.id) return null;
        const type = Object.hasOwn(config.providerTemplates, item.type) ? item.type : 'custom';
        const models = Array.isArray(item.models) ? [...new Set(item.models.filter(model => typeof model === 'string').map(model => model.trim()).filter(Boolean))].slice(0, 100) : [];
        return {
            id: String(item.id),
            type,
            name: String(item.name || config.providerTemplates[type].name).slice(0, 80),
            endpoint: String(item.endpoint || config.providerTemplates[type].endpoint).trim(),
            models,
            protocol: ['auto', 'openai', 'anthropic', 'responses', 'gemini'].includes(item.protocol) ? item.protocol : config.providerTemplates[type].adapter || 'openai',
            modelProtocols: item.modelProtocols && typeof item.modelProtocols === 'object' && !Array.isArray(item.modelProtocols) ? Object.fromEntries(Object.entries(item.modelProtocols).filter(([model, protocol]) => models.includes(model) && ['openai', 'anthropic', 'responses'].includes(protocol)).slice(0, 100)) : {},
            headers: normalizeHeaders(item.headers),
            rememberKey: Boolean(item.rememberKey),
            createdAt: Number(item.createdAt) || Date.now()
        };
    }

    function normalizeAgent(item) {
        if (!item || typeof item !== 'object' || !item.name) return null;
        return {
            id: typeof item.id === 'string' ? item.id : utils.createId('agent'),
            name: String(item.name).slice(0, 60),
            role: String(item.role || '').slice(0, 100),
            prompt: String(item.prompt || '').slice(0, 30000),
            modelSelection: String(item.modelSelection || ''),
            includeHistory: item.includeHistory !== false,
            allowTools: item.allowTools !== false,
            skillIds: Array.isArray(item.skillIds) ? [...new Set(item.skillIds.filter(id => typeof id === 'string'))].slice(0, 30) : []
        };
    }

    function normalizeSkill(item) {
        if (!item || typeof item !== 'object' || !String(item.name || '').trim()) return null;
        return { id: typeof item.id === 'string' ? item.id : utils.createId('skill'), name: String(item.name).trim().slice(0, 80), description: String(item.description || '').trim().slice(0, 500), instructions: String(item.instructions || '').trim().slice(0, 50000), trigger: String(item.trigger || '').trim().slice(0, 240), allowedTools: Array.isArray(item.allowedTools) ? [...new Set(item.allowedTools.filter(tool => typeof tool === 'string'))].slice(0, 80) : [], enabled: item.enabled !== false, createdAt: Number(item.createdAt) || Date.now() };
    }

    function normalizePromptTemplate(item) {
        if (!item || typeof item !== 'object' || !String(item.name || '').trim()) return null;
        return { id: typeof item.id === 'string' ? item.id : utils.createId('template'), name: String(item.name).trim().slice(0, 80), instructions: String(item.instructions || '').trim().slice(0, 30000), skillIds: Array.isArray(item.skillIds) ? item.skillIds.filter(id => typeof id === 'string').slice(0, 30) : [] };
    }

    function normalizeSettings(value) {
        const candidate = value && typeof value === 'object' ? value : {};
        const settings = { ...config.defaultSettings };
        settings.systemPrompt = typeof candidate.systemPrompt === 'string' ? candidate.systemPrompt.slice(0, 30000) : settings.systemPrompt;
        settings.temperature = utils.clamp(candidate.temperature, 0, 2, settings.temperature);
        settings.maxTokens = utils.clamp(candidate.maxTokens, 128, 131072, settings.maxTokens);
        settings.contextWindow = utils.clamp(candidate.contextWindow, 2, 500, settings.contextWindow);
        settings.streaming = typeof candidate.streaming === 'boolean' ? candidate.streaming : settings.streaming;
        settings.autoTools = typeof candidate.autoTools === 'boolean' ? candidate.autoTools : settings.autoTools;
        settings.nativeReasoning = Boolean(candidate.nativeReasoning);
        settings.theme = ['dark', 'light', 'system'].includes(candidate.theme) ? candidate.theme : settings.theme;
        settings.fontSize = ['small', 'normal', 'large'].includes(candidate.fontSize) ? candidate.fontSize : settings.fontSize;
        settings.sendShortcut = ['enter', 'ctrl-enter'].includes(candidate.sendShortcut) ? candidate.sendShortcut : settings.sendShortcut;
        settings.reduceMotion = Boolean(candidate.reduceMotion);
        settings.activeModel = typeof candidate.activeModel === 'string' ? candidate.activeModel : '';
        settings.thinkingMode = ['fast', 'balanced', 'deep'].includes(candidate.thinkingMode) ? candidate.thinkingMode : settings.thinkingMode;
        settings.workflowMode = ['direct', 'agent', 'chain', 'parallel', 'review', 'orchestrator'].includes(candidate.workflowMode) ? candidate.workflowMode : settings.workflowMode;
        settings.selectedAgents = Array.isArray(candidate.selectedAgents) ? candidate.selectedAgents.filter(item => typeof item === 'string').slice(0, config.maxAgentCount) : [];
        settings.sidebarCollapsed = Boolean(candidate.sidebarCollapsed);
        return settings;
    }

    function normalizeState(candidate) {
        if (!candidate || typeof candidate !== 'object') return defaultState();
        const conversations = Array.isArray(candidate.conversations) ? candidate.conversations.map(normalizeConversation).filter(Boolean) : [];
        const state = {
            version: config.version,
            conversations,
            profiles: Array.isArray(candidate.profiles) ? candidate.profiles.map(normalizeProfile).filter(Boolean) : [],
            agents: Array.isArray(candidate.agents) ? candidate.agents.map(normalizeAgent).filter(Boolean) : [],
            skills: Array.isArray(candidate.skills) ? candidate.skills.map(normalizeSkill).filter(Boolean).slice(0, config.maxSkillCount) : [],
            promptTemplates: Array.isArray(candidate.promptTemplates) ? candidate.promptTemplates.map(normalizePromptTemplate).filter(Boolean).slice(0, 100) : [],
            settings: normalizeSettings(candidate.settings),
            activeConversationId: typeof candidate.activeConversationId === 'string' && conversations.some(item => item.id === candidate.activeConversationId) ? candidate.activeConversationId : conversations[0]?.id || null
        };
        return state;
    }

    function getSecret(profileId) {
        if (Object.hasOwn(temporarySecrets, profileId)) return temporarySecrets[profileId];
        const temporary = storageRead(global.sessionStorage, config.sessionSecretsKey) || {};
        if (typeof temporary[profileId] === 'string') return temporary[profileId];
        const persistent = storageRead(global.localStorage, config.persistentSecretsKey) || {};
        return typeof persistent[profileId] === 'string' ? persistent[profileId] : '';
    }

    function setSecret(profileId, secret, persist) {
        const currentSession = storageRead(global.sessionStorage, config.sessionSecretsKey) || {};
        const currentPersistent = storageRead(global.localStorage, config.persistentSecretsKey) || {};
        delete currentSession[profileId];
        delete currentPersistent[profileId];
        delete temporarySecrets[profileId];

        if (secret) {
            const target = persist ? currentPersistent : currentSession;
            target[profileId] = String(secret);
            const targetStorage = persist ? global.localStorage : global.sessionStorage;
            const key = persist ? config.persistentSecretsKey : config.sessionSecretsKey;
            if (!storageWrite(targetStorage, key, target)) temporarySecrets[profileId] = String(secret);
        }

        if (!persist) storageWrite(global.localStorage, config.persistentSecretsKey, currentPersistent);
        if (persist) storageWrite(global.sessionStorage, config.sessionSecretsKey, currentSession);
        if (!secret) { storageWrite(global.localStorage, config.persistentSecretsKey, currentPersistent); storageWrite(global.sessionStorage, config.sessionSecretsKey, currentSession); }
    }

    function migrateLegacy(legacy) {
        if (!legacy || !Array.isArray(legacy.chats)) return null;
        const state = defaultState();
        const lookup = new Map();
        const providerMap = { claude: 'anthropic', google: 'gemini' };

        legacy.chats.forEach(oldChat => {
            if (!oldChat || typeof oldChat !== 'object') return;
            const type = providerMap[oldChat.provider] || oldChat.provider || 'openrouter';
            const safeType = Object.hasOwn(config.providerTemplates, type) ? type : 'custom';
            const template = config.providerTemplates[safeType];
            const endpoint = oldChat.customUrl || template.endpoint;
            const key = `${safeType}\u0000${endpoint}\u0000${oldChat.apiKey || ''}`;
            let profile = lookup.get(key);

            if (!profile) {
                profile = normalizeProfile({ id: utils.createId('provider'), type: safeType, name: template.name, endpoint, models: [], rememberKey: false });
                state.profiles.push(profile);
                lookup.set(key, profile);
                if (oldChat.apiKey) setSecret(profile.id, oldChat.apiKey, false);
            }

            if (typeof oldChat.model === 'string' && oldChat.model.trim() && !profile.models.includes(oldChat.model.trim())) profile.models.push(oldChat.model.trim());
            const conversation = normalizeConversation(oldChat);
            if (!conversation) return;
            conversation.messages.forEach(message => {
                if (message.role === 'assistant') { message.profileId = profile.id; message.providerName = profile.name; message.model = oldChat.model || ''; }
            });
            state.conversations.push(conversation);
            if (!state.settings.activeModel && oldChat.model) state.settings.activeModel = utils.makeModelSelection(profile.id, oldChat.model);
        });

        state.activeConversationId = state.conversations[0]?.id || null;
        return state;
    }

    async function readState() {
        if (database) {
            try { return await databaseOperation('readonly', store => store.get('state')); }
            catch { database = null; }
        }
        return storageRead(global.localStorage, config.stateKey) || memoryFallback;
    }

    async function writeState(state) {
        const snapshot = normalizeState(state);
        if (database) {
            try { await databaseOperation('readwrite', store => store.put(snapshot, 'state')); return; }
            catch { database = null; }
        }

        if (!storageWrite(global.localStorage, config.stateKey, snapshot)) {
            memoryFallback = snapshot;
            throw new Error('O navegador não conseguiu salvar os dados. Exporte um backup antes de fechar esta página.');
        }
    }

    async function initialize() {
        database = await openDatabase();
        let candidate = await readState();
        let migrated = false;

        if (!candidate) {
            const legacy = storageRead(global.localStorage, config.legacyStateKey);
            if (legacy) { candidate = migrateLegacy(legacy); migrated = Boolean(candidate); }
        }

        app.state = normalizeState(candidate || defaultState());
        if (!app.state.agents.length && app.agents) app.state.agents = app.agents.createDefaults();
        if (!app.state.skills.length && app.skills) app.state.skills = app.skills.createDefaults();
        if (!app.state.promptTemplates.length && app.skills) app.state.promptTemplates = app.skills.createDefaultTemplates();

        if (migrated) {
            await writeState(app.state);
            try { global.localStorage.removeItem(config.legacyStateKey); }
            catch { /* A nova cópia segue válida mesmo quando o legado não pode ser removido. */ }
        }

        return { state: app.state, migrated };
    }

    function scheduleSave() {
        global.clearTimeout(saveTimer);
        saveTimer = global.setTimeout(() => { flush().catch(error => app.ui && app.ui.toast(error.message, 'error')); }, 180);
    }

    function flush() {
        global.clearTimeout(saveTimer);
        saveChain = saveChain.catch(() => undefined).then(() => writeState(app.state));
        return saveChain;
    }

    function exportData(includeSecrets) {
        const result = { format: 'chatui-backup', version: config.version, exportedAt: new Date().toISOString(), state: normalizeState(app.state) };
        if (includeSecrets) {
            result.secrets = {};
            app.state.profiles.forEach(profile => { const secret = getSecret(profile.id); if (secret) result.secrets[profile.id] = secret; });
        }
        return result;
    }

    async function importData(candidate) {
        let next;
        if (candidate && candidate.format === 'chatui-backup' && candidate.state) next = normalizeState(candidate.state);
        else if (candidate && Array.isArray(candidate.chats)) next = migrateLegacy(candidate);
        else if (candidate && Array.isArray(candidate.conversations)) next = normalizeState(candidate);
        if (!next) throw new Error('O arquivo não contém um backup reconhecido do ChatUI.');

        app.state = next;
        if (!app.state.agents.length && app.agents) app.state.agents = app.agents.createDefaults();
        if (!app.state.skills.length && app.skills) app.state.skills = app.skills.createDefaults();
        if (!app.state.promptTemplates.length && app.skills) app.state.promptTemplates = app.skills.createDefaultTemplates();
        if (candidate.secrets && typeof candidate.secrets === 'object') {
            app.state.profiles.forEach(profile => {
                if (typeof candidate.secrets[profile.id] === 'string') setSecret(profile.id, candidate.secrets[profile.id], profile.rememberKey);
            });
        }
        await flush();
        return app.state;
    }

    async function clearAll() {
        Object.keys(temporarySecrets).forEach(key => delete temporarySecrets[key]);
        try { global.localStorage.removeItem(config.persistentSecretsKey); global.localStorage.removeItem(config.stateKey); global.localStorage.removeItem(config.legacyStateKey); }
        catch { /* Algumas origens file:// restringem localStorage. */ }
        try { global.sessionStorage.removeItem(config.sessionSecretsKey); }
        catch { /* Fallback em memória já foi apagado. */ }
        app.state = defaultState();
        if (app.agents) app.state.agents = app.agents.createDefaults();
        if (app.skills) { app.state.skills = app.skills.createDefaults(); app.state.promptTemplates = app.skills.createDefaultTemplates(); }
        await flush();
    }

    app.store = Object.freeze({ initialize, scheduleSave, flush, getSecret, setSecret, exportData, importData, clearAll, normalizeState, normalizeProfile, normalizeAgent, normalizeConversation, normalizeMessage, normalizeHeaders, normalizeWorkspace, normalizeWorkspaceEntry, normalizeSkill, normalizePromptTemplate });
})(window);
