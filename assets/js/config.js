/* Configurações compartilhadas. Scripts clássicos mantêm compatibilidade com file://. */
(function initializeConfiguration(global) {
    'use strict';

    const namespace = global.ChatUI || (global.ChatUI = {});

    namespace.config = Object.freeze({
        version: '0.9.0',
        databaseName: 'chatui-v0.8',
        stateKey: 'chatui-v0.8-state',
        legacyStateKey: 'chatbot-data',
        persistentSecretsKey: 'chatui-v0.8-persistent-secrets',
        sessionSecretsKey: 'chatui-v0.8-session-secrets',
        maxAttachmentBytes: 2 * 1024 * 1024,
        maxTextAttachmentBytes: 512 * 1024,
        maxAttachments: 6,
        maxToolRounds: 24,
        maxAgentCount: 8,
        maxWorkspaceEntries: 400,
        maxWorkspaceBytes: 12 * 1024 * 1024,
        maxWorkspaceFileBytes: 1024 * 1024,
        maxWorkspaceVersions: 12,
        maxSkillCount: 120,
        requestTimeout: 180000,
        thinkingInstructions: Object.freeze({
            fast: 'Responda diretamente e priorize objetividade.',
            balanced: 'Considere o contexto e responda com precisão e clareza.',
            deep: 'Avalie alternativas, verifique premissas e entregue uma resposta fundamentada. Não apresente raciocínio interno oculto; apresente apenas conclusões e justificativas úteis.'
        }),
        providerTemplates: Object.freeze({
            openrouter: { name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1/chat/completions', models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet'], adapter: 'openai' },
            openai: { name: 'OpenAI', endpoint: 'https://api.openai.com/v1/chat/completions', models: ['gpt-4o-mini', 'gpt-4o'], adapter: 'openai' },
            responses: { name: 'OpenAI Responses', endpoint: 'https://api.openai.com/v1/responses', models: [], adapter: 'responses' },
            opencode: { name: 'OpenCode Go', endpoint: 'https://opencode.ai/zen/go/v1', models: [], adapter: 'auto' },
            anthropic: { name: 'Anthropic', endpoint: 'https://api.anthropic.com/v1/messages', models: ['claude-3-5-sonnet-latest'], adapter: 'anthropic' },
            gemini: { name: 'Google Gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models', models: ['gemini-2.0-flash'], adapter: 'gemini' },
            groq: { name: 'Groq', endpoint: 'https://api.groq.com/openai/v1/chat/completions', models: ['llama-3.3-70b-versatile'], adapter: 'openai' },
            mistral: { name: 'Mistral', endpoint: 'https://api.mistral.ai/v1/chat/completions', models: ['mistral-small-latest'], adapter: 'openai' },
            together: { name: 'Together AI', endpoint: 'https://api.together.xyz/v1/chat/completions', models: [], adapter: 'openai' },
            xai: { name: 'xAI', endpoint: 'https://api.x.ai/v1/chat/completions', models: [], adapter: 'openai' },
            ollama: { name: 'Ollama local', endpoint: 'http://127.0.0.1:11434/v1/chat/completions', models: ['llama3.2'], adapter: 'openai' },
            custom: { name: 'API personalizada', endpoint: '', models: [], adapter: 'openai' }
        }),
        defaultSettings: Object.freeze({
            systemPrompt: 'Você é um assistente útil, preciso e direto. Responda no idioma utilizado pela pessoa.',
            temperature: 0.7,
            maxTokens: 4096,
            contextWindow: 40,
            streaming: true,
            autoTools: true,
            nativeReasoning: false,
            theme: 'dark',
            fontSize: 'normal',
            sendShortcut: 'enter',
            reduceMotion: false,
            activeModel: '',
            thinkingMode: 'balanced',
            workflowMode: 'direct',
            selectedAgents: [],
            sidebarCollapsed: false
        })
    });
})(window);
