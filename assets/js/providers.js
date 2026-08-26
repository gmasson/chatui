/* Adaptadores HTTP/SSE: Chat Completions, Responses, Anthropic, Gemini e OpenCode Go. */
(function initializeProviders(global) {
    'use strict';

    const app = global.ChatUI;
    const { config, utils } = app;

    function findProfile(profileId) {
        return app.state.profiles.find(profile => profile.id === profileId) || null;
    }

    function resolveSelection(selection) {
        const parsed = utils.parseModelSelection(selection || app.state.settings.activeModel);
        if (!parsed) throw new Error('Escolha um modelo. Cadastre uma API em Configurações → Provedores.');
        const profile = findProfile(parsed.profileId);
        if (!profile) throw new Error('O provedor escolhido não está mais configurado.');
        if (!profile.models.includes(parsed.model)) throw new Error('O modelo escolhido não existe na configuração atual do provedor.');
        if (!utils.validateUrl(profile.endpoint)) throw new Error('O endpoint configurado precisa começar com http:// ou https://.');
        const secret = app.store.getSecret(profile.id);
        if (!secret && !['ollama', 'custom'].includes(profile.type)) throw new Error(`Informe a chave de API de ${profile.name} nas configurações.`);
        return { profile, model: parsed.model, secret };
    }

    function userParts(message) {
        const parts = [];
        let text = utils.messageText(message);
        const attachments = Array.isArray(message.attachments) ? message.attachments : [];
        attachments.filter(file => file.content && !file.dataUrl).forEach(file => {
            text += `\n\n[Arquivo: ${file.name}]\n${file.content}\n[Fim do arquivo]`;
        });
        if (text) parts.push({ type: 'text', text });
        attachments.filter(file => file.dataUrl).forEach(file => parts.push({ type: 'image', dataUrl: file.dataUrl, mimeType: file.type }));
        return parts;
    }

    function openAiMessages(messages, systemPrompt) {
        const result = [];
        if (systemPrompt) result.push({ role: 'system', content: systemPrompt });

        messages.forEach(message => {
            if (message.role === 'system') return;
            if (message.role === 'tool') { result.push({ role: 'tool', tool_call_id: message.toolCallId, content: String(message.content || '') }); return; }

            const normalized = { role: message.role === 'assistant' ? 'assistant' : 'user' };
            if (message.role === 'assistant' && Array.isArray(message.toolCalls) && message.toolCalls.length) {
                normalized.content = message.content || null;
                normalized.tool_calls = message.toolCalls.map(call => ({ id: call.id, type: 'function', function: { name: call.name, arguments: typeof call.arguments === 'string' ? call.arguments : JSON.stringify(call.arguments || {}) } }));
            } else if (message.role === 'user') {
                const parts = userParts(message);
                normalized.content = parts.some(part => part.type === 'image') ? parts.map(part => part.type === 'image' ? { type: 'image_url', image_url: { url: part.dataUrl } } : { type: 'text', text: part.text }) : parts.map(part => part.text).join('\n');
            } else normalized.content = utils.messageText(message);
            result.push(normalized);
        });

        return result;
    }

    function responsesMessages(messages) {
        const result = [];
        messages.forEach(message => {
            if (message.role === 'system') return;
            if (message.role === 'tool') { result.push({ type: 'function_call_output', call_id: message.toolCallId, output: String(message.content || '') }); return; }
            if (message.role === 'assistant' && Array.isArray(message.toolCalls) && message.toolCalls.length) {
                if (message.content) result.push({ role: 'assistant', content: [{ type: 'output_text', text: message.content }] });
                message.toolCalls.forEach(call => result.push({ type: 'function_call', call_id: call.id, name: call.name, arguments: typeof call.arguments === 'string' ? call.arguments : JSON.stringify(call.arguments || {}) }));
                return;
            }
            if (message.role === 'assistant') { result.push({ role: 'assistant', content: [{ type: 'output_text', text: utils.messageText(message) }] }); return; }
            const parts = userParts(message).map(part => part.type === 'image' ? { type: 'input_image', image_url: part.dataUrl } : { type: 'input_text', text: part.text });
            result.push({ role: 'user', content: parts });
        });
        return result;
    }

    function anthropicMessages(messages) {
        const result = [];

        function push(role, content) {
            const previous = result[result.length - 1];
            const normalized = Array.isArray(content) ? content : [{ type: 'text', text: String(content || '') }];
            if (previous && previous.role === role) previous.content.push(...normalized);
            else result.push({ role, content: normalized });
        }

        messages.forEach(message => {
            if (message.role === 'system') return;
            if (message.role === 'tool') { push('user', [{ type: 'tool_result', tool_use_id: message.toolCallId, content: String(message.content || '') }]); return; }

            if (message.role === 'assistant' && message.toolCalls?.length) {
                const parts = [];
                if (message.content) parts.push({ type: 'text', text: message.content });
                message.toolCalls.forEach(call => parts.push({ type: 'tool_use', id: call.id, name: call.name, input: typeof call.arguments === 'string' ? utils.safeJsonParse(call.arguments, {}) : call.arguments || {} }));
                push('assistant', parts);
                return;
            }

            if (message.role === 'user') {
                const parts = userParts(message).map(part => {
                    if (part.type !== 'image') return { type: 'text', text: part.text };
                    const match = part.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
                    if (!match) throw new Error('Imagem anexada inválida.');
                    return { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } };
                });
                push('user', parts);
            } else push('assistant', utils.messageText(message));
        });

        return result;
    }

    function geminiMessages(messages) {
        const result = [];
        function push(role, parts) {
            const previous = result[result.length - 1];
            if (previous && previous.role === role) previous.parts.push(...parts);
            else result.push({ role, parts });
        }

        messages.forEach(message => {
            if (message.role === 'system') return;
            if (message.role === 'tool') { push('user', [{ functionResponse: { name: message.name, response: { result: String(message.content || '') } } }]); return; }
            if (message.role === 'assistant' && message.toolCalls?.length) {
                const parts = message.content ? [{ text: message.content }] : [];
                message.toolCalls.forEach(call => parts.push({ functionCall: { name: call.name, args: typeof call.arguments === 'string' ? utils.safeJsonParse(call.arguments, {}) : call.arguments || {} } }));
                push('model', parts);
                return;
            }

            if (message.role === 'user') {
                const parts = userParts(message).map(part => {
                    if (part.type !== 'image') return { text: part.text };
                    const match = part.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
                    if (!match) throw new Error('Imagem anexada inválida.');
                    return { inlineData: { mimeType: match[1], data: match[2] } };
                });
                push('user', parts);
            } else push('model', [{ text: utils.messageText(message) }]);
        });

        return result;
    }

    function resolveProtocol(profile, model) {
        if (profile.modelProtocols?.[model]) return profile.modelProtocols[model];
        if (profile.protocol && profile.protocol !== 'auto') return profile.protocol;
        if (profile.type === 'opencode') {
            if (/^(?:gpt|o[134](?:-|$)|grok)/i.test(model)) return 'responses';
            if (/^(?:claude|minimax|qwen)/i.test(model)) return 'anthropic';
            return 'openai';
        }
        return app.config.providerTemplates[profile.type]?.adapter || 'openai';
    }

    function resolveEndpoint(profile, adapter) {
        const original = profile.endpoint.replace(/\/+$/, '');
        if (profile.type !== 'opencode') return original;
        const base = original.replace(/\/(?:chat\/completions|messages|responses|models)\/?$/, '');
        return `${base}/${adapter === 'anthropic' ? 'messages' : adapter === 'responses' ? 'responses' : 'chat/completions'}`;
    }

    function baseHeaders(profile, secret, adapter) {
        const headers = { 'Content-Type': 'application/json', ...app.store.normalizeHeaders(profile.headers) };
        if (adapter === 'anthropic') {
            headers['x-api-key'] = secret;
            headers['anthropic-version'] = '2023-06-01';
            headers['anthropic-dangerous-direct-browser-access'] = 'true';
            if (profile.type === 'opencode' && secret) headers.Authorization = `Bearer ${secret}`;
        } else if (adapter === 'gemini') headers['x-goog-api-key'] = secret;
        else if (secret) headers.Authorization = `Bearer ${secret}`;
        if (profile.type === 'openrouter') headers['X-Title'] = `ChatUI ${config.version}`;
        return headers;
    }

    function buildRequest(resolved, options) {
        const { profile, model, secret } = resolved;
        const settings = app.state.settings;
        const tools = options.tools || [];
        const stream = options.stream !== false;
        const adapter = resolveProtocol(profile, model);
        const headers = baseHeaders(profile, secret, adapter);
        let url = resolveEndpoint(profile, adapter);
        let body;

        if (adapter === 'anthropic') {
            body = { model, max_tokens: options.maxTokens || settings.maxTokens, messages: anthropicMessages(options.messages), temperature: options.temperature ?? settings.temperature, stream };
            if (options.systemPrompt) body.system = options.systemPrompt;
            if (tools.length) body.tools = tools.map(tool => ({ name: tool.name, description: tool.description, input_schema: tool.parameters }));
            if (settings.nativeReasoning && options.thinkingMode === 'deep') {
                body.max_tokens = Math.max(body.max_tokens, 2048);
                body.thinking = { type: 'enabled', budget_tokens: Math.min(10000, body.max_tokens - 1) };
                body.temperature = 1;
            }
        } else if (adapter === 'gemini') {
            url = `${url}/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
            body = { contents: geminiMessages(options.messages), generationConfig: { temperature: options.temperature ?? settings.temperature, maxOutputTokens: options.maxTokens || settings.maxTokens } };
            if (options.systemPrompt) body.systemInstruction = { parts: [{ text: options.systemPrompt }] };
            if (tools.length) body.tools = [{ functionDeclarations: tools.map(tool => ({ name: tool.name, description: tool.description, parameters: tool.parameters })) }];
            if (settings.nativeReasoning) body.generationConfig.thinkingConfig = { thinkingBudget: { fast: 0, balanced: 1024, deep: 4096 }[options.thinkingMode || 'balanced'] };
        } else if (adapter === 'responses') {
            body = { model, input: responsesMessages(options.messages), max_output_tokens: options.maxTokens || settings.maxTokens, stream };
            if (options.systemPrompt) body.instructions = options.systemPrompt;
            if (tools.length) body.tools = tools.map(tool => ({ type: 'function', name: tool.name, description: tool.description, parameters: tool.parameters }));
            if (settings.nativeReasoning) body.reasoning = { effort: { fast: 'low', balanced: 'medium', deep: 'high' }[options.thinkingMode || 'balanced'], summary: 'auto' };
        } else {
            body = { model, messages: openAiMessages(options.messages, options.systemPrompt), temperature: options.temperature ?? settings.temperature, max_tokens: options.maxTokens || settings.maxTokens, stream };
            if (tools.length) body.tools = tools.map(tool => ({ type: 'function', function: tool }));
            if (settings.nativeReasoning && profile.type === 'openai') body.reasoning_effort = { fast: 'low', balanced: 'medium', deep: 'high' }[options.thinkingMode || 'balanced'];
        }

        return { url, init: { method: 'POST', headers, body: JSON.stringify(body) }, adapter };
    }

    function normalizeUsage(value) {
        if (!value || typeof value !== 'object') return null;
        return { input: Number(value.prompt_tokens || value.input_tokens || value.promptTokenCount) || 0, output: Number(value.completion_tokens || value.output_tokens || value.candidatesTokenCount) || 0, estimated: false };
    }

    function parseJsonResponse(adapter, payload) {
        if (adapter === 'responses') {
            const items = Array.isArray(payload.output) ? payload.output : [];
            const text = typeof payload.output_text === 'string' ? payload.output_text : items.filter(item => item.type === 'message').flatMap(item => Array.isArray(item.content) ? item.content : []).filter(part => part.type === 'output_text' || part.type === 'text').map(part => part.text || '').join('');
            const summaries = items.filter(item => item.type === 'reasoning').flatMap(item => Array.isArray(item.summary) ? item.summary : []).map(part => part.text || '').filter(Boolean);
            return { text, toolCalls: items.filter(item => item.type === 'function_call').map(item => ({ id: item.call_id || item.id || utils.createId('tool'), name: item.name, arguments: item.arguments || '{}' })), usage: normalizeUsage(payload.usage), reasoningSummary: summaries.join('\n') };
        }
        if (adapter === 'anthropic') {
            const content = Array.isArray(payload.content) ? payload.content : [];
            return {
                text: content.filter(part => part.type === 'text').map(part => part.text).join(''),
                toolCalls: content.filter(part => part.type === 'tool_use').map(part => ({ id: part.id || utils.createId('tool'), name: part.name, arguments: part.input || {} })),
                usage: normalizeUsage(payload.usage)
            };
        }

        if (adapter === 'gemini') {
            const parts = payload.candidates?.[0]?.content?.parts || [];
            return {
                text: parts.filter(part => typeof part.text === 'string').map(part => part.text).join(''),
                toolCalls: parts.filter(part => part.functionCall).map(part => ({ id: utils.createId('tool'), name: part.functionCall.name, arguments: part.functionCall.args || {} })),
                usage: normalizeUsage(payload.usageMetadata)
            };
        }

        const message = payload.choices?.[0]?.message || {};
        return {
            text: typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content.map(part => part.text || '').join('') : '',
            toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls.map(call => ({ id: call.id || utils.createId('tool'), name: call.function?.name || '', arguments: call.function?.arguments || '{}' })) : [],
            usage: normalizeUsage(payload.usage)
        };
    }

    async function consumeSSE(response, handler) {
        if (!response.body || typeof response.body.getReader !== 'function') throw new Error('O navegador não conseguiu ler a resposta em streaming.');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = '';

        function process(block) {
            const dataLines = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart());
            if (!dataLines.length) return;
            const data = dataLines.join('\n').trim();
            if (!data || data === '[DONE]') return;
            const payload = utils.safeJsonParse(data, null);
            if (payload) handler(payload);
        }

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            pending += decoder.decode(value, { stream: true });
            let match;
            while ((match = /\r?\n\r?\n/.exec(pending))) {
                process(pending.slice(0, match.index));
                pending = pending.slice(match.index + match[0].length);
            }
        }

        pending += decoder.decode();
        if (pending.trim()) process(pending);
    }

    async function parseStreamingResponse(adapter, response, onToken, onReasoning) {
        let text = '';
        let usage = null;
        let reasoningSummary = '';
        const calls = new Map();

        function emit(delta) {
            if (!delta) return;
            text += delta;
            if (onToken) onToken(delta, text);
        }

        await consumeSSE(response, payload => {
            if (payload.error) throw new Error(payload.error.message || 'O provedor retornou um erro durante o streaming.');

            if (adapter === 'responses') {
                if (payload.type === 'response.output_text.delta') emit(payload.delta || '');
                if (payload.type === 'response.reasoning_summary_text.delta') {
                    reasoningSummary += payload.delta || '';
                    if (onReasoning && payload.delta) onReasoning(payload.delta, reasoningSummary);
                }
                if (payload.type === 'response.output_item.added' && payload.item?.type === 'function_call') {
                    const key = payload.item.id || payload.item.call_id || String(payload.output_index ?? calls.size);
                    calls.set(key, { id: payload.item.call_id || payload.item.id || utils.createId('tool'), name: payload.item.name || '', arguments: payload.item.arguments || '' });
                }
                if (payload.type === 'response.function_call_arguments.delta') {
                    const key = payload.item_id || String(payload.output_index ?? 0);
                    const call = calls.get(key) || [...calls.values()][Number(payload.output_index) || 0];
                    if (call) call.arguments += payload.delta || '';
                }
                if (payload.type === 'response.output_item.done' && payload.item?.type === 'function_call') {
                    const key = payload.item.id || payload.item.call_id || String(payload.output_index ?? calls.size);
                    const previous = calls.get(key);
                    calls.set(key, { id: payload.item.call_id || previous?.id || utils.createId('tool'), name: payload.item.name || previous?.name || '', arguments: payload.item.arguments || previous?.arguments || '{}' });
                }
                if (payload.type === 'response.completed') {
                    usage = normalizeUsage(payload.response?.usage) || usage;
                    const final = parseJsonResponse('responses', payload.response || {});
                    if (!reasoningSummary && final.reasoningSummary) reasoningSummary = final.reasoningSummary;
                    if (!text && final.text) emit(final.text);
                    if (!calls.size) final.toolCalls.forEach(call => calls.set(call.id, call));
                }
                return;
            }

            if (adapter === 'anthropic') {
                if (payload.type === 'message_start') usage = normalizeUsage(payload.message?.usage) || usage;
                if (payload.type === 'content_block_start' && payload.content_block?.type === 'tool_use') calls.set(payload.index, { id: payload.content_block.id || utils.createId('tool'), name: payload.content_block.name, arguments: '' });
                if (payload.type === 'content_block_delta' && payload.delta?.type === 'text_delta') emit(payload.delta.text);
                if (payload.type === 'content_block_delta' && payload.delta?.type === 'input_json_delta') { const call = calls.get(payload.index); if (call) call.arguments += payload.delta.partial_json || ''; }
                if (payload.type === 'message_delta' && payload.usage) {
                    const latest = normalizeUsage(payload.usage);
                    usage = { input: latest.input || usage?.input || 0, output: latest.output || usage?.output || 0, estimated: false };
                }
                return;
            }

            if (adapter === 'gemini') {
                const parts = payload.candidates?.[0]?.content?.parts || [];
                parts.forEach(part => {
                    if (typeof part.text === 'string') emit(part.text);
                    if (part.functionCall) calls.set(calls.size, { id: utils.createId('tool'), name: part.functionCall.name, arguments: part.functionCall.args || {} });
                });
                if (payload.usageMetadata) usage = normalizeUsage(payload.usageMetadata);
                return;
            }

            const choice = payload.choices?.[0] || {};
            const delta = choice.delta || {};
            if (typeof delta.content === 'string') emit(delta.content);
            else if (Array.isArray(delta.content)) delta.content.forEach(part => { if (part.text) emit(part.text); });

            (delta.tool_calls || []).forEach(part => {
                const index = Number(part.index) || 0;
                let call = calls.get(index);
                if (!call) { call = { id: part.id || utils.createId('tool'), name: '', arguments: '' }; calls.set(index, call); }
                if (part.id) call.id = part.id;
                if (part.function?.name) call.name += part.function.name;
                if (part.function?.arguments) call.arguments += part.function.arguments;
            });

            if (payload.usage) usage = normalizeUsage(payload.usage);
        });

        return { text, toolCalls: [...calls.values()], usage, reasoningSummary };
    }

    function requestController(parentSignal) {
        const controller = new AbortController();
        let timedOut = false;
        const timer = global.setTimeout(() => { timedOut = true; controller.abort(); }, config.requestTimeout);
        const abort = () => controller.abort();
        if (parentSignal) {
            if (parentSignal.aborted) controller.abort();
            else parentSignal.addEventListener('abort', abort, { once: true });
        }
        return {
            signal: controller.signal,
            timedOut: () => timedOut,
            cleanup: () => { global.clearTimeout(timer); if (parentSignal) parentSignal.removeEventListener('abort', abort); }
        };
    }

    async function request(options) {
        const resolved = resolveSelection(options.selection);
        const prepared = buildRequest(resolved, options);
        const controller = requestController(options.signal);
        const maxRetries = 3;
        let lastError;

        try {
            for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
                try {
                    if (attempt > 1 && options.onStatus) options.onStatus(`Tentativa ${attempt} de ${maxRetries}…`);
                    const response = await global.fetch(prepared.url, { ...prepared.init, signal: controller.signal });
                    if (!response.ok) {
                        let detail = response.statusText || 'Falha na requisição';
                        try { const payload = await response.json(); detail = payload.error?.message || payload.message || detail; }
                        catch { /* Mantém a mensagem HTTP sem revelar dados de autenticação. */ }
                        throw new Error(`HTTP ${response.status} — ${detail}`);
                    }

                    const contentType = response.headers.get('content-type') || '';
                    const result = options.stream !== false && contentType.includes('text/event-stream') ? await parseStreamingResponse(prepared.adapter, response, options.onToken, options.onReasoning) : parseJsonResponse(prepared.adapter, await response.json());
                    if ((!options.stream || !contentType.includes('text/event-stream')) && result.text && options.onToken) options.onToken(result.text, result.text);
                    return { ...result, profile: resolved.profile, model: resolved.model };
                } catch (error) {
                    lastError = error;
                    if (error.name === 'AbortError') {
                        if (controller.timedOut()) throw new Error('A resposta excedeu o tempo máximo de espera. Tente novamente.');
                        throw error;
                    }
                    if (attempt < maxRetries) {
                        if (options.onStatus) options.onStatus(`Erro na tentativa ${attempt}. Aguardando 3s para tentar novamente…`);
                        await new Promise(resolve => global.setTimeout(resolve, 3000));
                        continue;
                    }
                    if (error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(error.message || '')) {
                        throw new Error(`Não foi possível acessar ${resolved.profile.name}. Verifique internet, endpoint, CORS e, para APIs locais, se o serviço está em execução.`);
                    }
                    throw error;
                }
            }
            throw lastError;
        } finally {
            controller.cleanup();
        }
    }

    async function complete(options) {
        const messages = (options.messages || []).map(message => ({ ...message }));
        let definitions = options.allowTools !== false && app.state.settings.autoTools ? app.tools.definitions(options.allowedTools) : [];
        const traces = [];
        let finalUsage = null;

        for (let round = 0; round < config.maxToolRounds; round += 1) {
            if (round && options.onReset) options.onReset();
            let result;
            try {
                result = await request({ ...options, messages, tools: definitions, stream: options.stream !== false });
            } catch (error) {
                const unsupportedTools = definitions.length && /^HTTP (?:400|404|422)\b/.test(error.message || '') && /\b(?:tools?|functions?|function.call(?:ing)?|tool.choice)\b/i.test(error.message || '');
                if (!unsupportedTools) throw error;
                definitions = [];
                if (options.onReset) options.onReset();
                result = await request({ ...options, messages, tools: [], stream: options.stream !== false });
            }
            finalUsage = result.usage || finalUsage;
            if (!result.toolCalls.length || !definitions.length) return { ...result, usage: finalUsage, traces };

            messages.push({ role: 'assistant', content: result.text || '', toolCalls: result.toolCalls });
            for (const call of result.toolCalls) {
                if (options.signal?.aborted) throw new DOMException('Geração cancelada.', 'AbortError');
                const argumentsValue = typeof call.arguments === 'string' ? utils.safeJsonParse(call.arguments, null) : call.arguments;
                let output;
                try {
                    if (!definitions.some(tool => tool.name === call.name)) throw new Error('Ferramenta não permitida.');
                    if (!argumentsValue || typeof argumentsValue !== 'object') throw new Error('Parâmetros inválidos.');
                    output = await app.tools.execute(call.name, argumentsValue, { conversationId: options.conversationId });
                } catch (error) { output = `Erro ao executar a ferramenta: ${error.message}`; }

                const tool = app.tools.get(call.name);
                const metadata = tool?.workspace ? utils.safeJsonParse(output, null) : null;
                const trace = { name: tool?.name || call.name, role: tool?.workspace ? 'Arquivo da conversa' : 'Ferramenta local', model: '', content: output, type: tool?.workspace ? 'workspace' : 'tool', filePath: metadata?.path || '' };
                traces.push(trace);
                if (options.onTool) options.onTool(trace);
                messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: output });
            }
        }

        throw new Error('O modelo excedeu o limite de chamadas automáticas de ferramentas.');
    }

    function formatError(error) {
        const message = String(error?.message || 'Erro desconhecido.');
        const status = message.match(/^HTTP (\d{3})/);
        if (!status) return message;
        const hints = {
            400: 'Confira modelo, parâmetros e formato da solicitação.',
            401: 'Verifique a chave de API nas configurações do provedor.',
            403: 'A chave não tem autorização para este recurso ou modelo.',
            404: 'Confira o endpoint e o identificador exato do modelo.',
            408: 'A solicitação demorou demais. Tente novamente.',
            429: 'Limite de requisições ou saldo atingido. Aguarde ou escolha outro modelo.',
            500: 'O provedor apresentou uma falha interna.',
            502: 'O provedor está temporariamente indisponível.',
            503: 'O serviço está temporariamente indisponível.'
        };
        return hints[status[1]] ? `${message}\n${hints[status[1]]}` : message;
    }

    app.providers = Object.freeze({ findProfile, resolveSelection, resolveProtocol, resolveEndpoint, buildRequest, request, complete, formatError, parseJsonResponse, parseStreamingResponse, consumeSSE, openAiMessages, responsesMessages, anthropicMessages, geminiMessages, normalizeUsage });
})(window);
