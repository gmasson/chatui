/* Agentes locais: execução individual, sequência, paralelo, revisão e planejamento. */
(function initializeAgents(global) {
    'use strict';

    const app = global.ChatUI;

    function createDefaults() {
        return [
            { id: app.utils.createId('agent'), name: 'Analista', role: 'Estrutura e alternativas', prompt: 'Analise a solicitação, identifique requisitos, riscos, alternativas e critérios objetivos. Entregue descobertas práticas e não invente informações.', modelSelection: '', includeHistory: true, allowTools: true },
            { id: app.utils.createId('agent'), name: 'Desenvolvedor', role: 'Implementação técnica', prompt: 'Atue como uma pessoa desenvolvedora experiente. Priorize código funcional, simplicidade, segurança, acessibilidade e desempenho. Explique decisões somente quando necessário.', modelSelection: '', includeHistory: true, allowTools: true },
            { id: app.utils.createId('agent'), name: 'Redator', role: 'Clareza e comunicação', prompt: 'Organize a resposta com linguagem direta, frases claras e informações verificáveis. Ajuste a comunicação ao objetivo e elimine clichês e repetições.', modelSelection: '', includeHistory: true, allowTools: true },
            { id: app.utils.createId('agent'), name: 'Revisor', role: 'Verificação e qualidade', prompt: 'Revise criticamente o material. Aponte inconsistências, fatos não sustentados, vulnerabilidades, omissões e melhorias. Proponha correções concretas.', modelSelection: '', includeHistory: true, allowTools: true }
        ];
    }

    function selectedAgents() {
        const chosen = app.state.settings.selectedAgents;
        return chosen.map(id => app.state.agents.find(agent => agent.id === id)).filter(Boolean).slice(0, app.config.maxAgentCount);
    }

    function validate(mode, agents) {
        if (mode === 'direct') return;
        if (!app.state.agents.length) throw new Error('Crie pelo menos um agente antes de usar a orquestração.');
        if (!agents.length) throw new Error('Selecione os agentes que participarão da resposta.');
        if (['chain', 'parallel', 'review', 'orchestrator'].includes(mode) && agents.length < 2) throw new Error('Este modo precisa de pelo menos dois agentes selecionados.');
    }

    function agentMessages(agent, original, contributions, mode) {
        const messages = agent.includeHistory ? original.map(message => ({ ...message })) : [{ ...original[original.length - 1] }];
        if (!contributions.length) return messages;

        const context = contributions.map((item, index) => `### Especialista ${index + 1}: ${item.name} — ${item.role || 'contribuição'}\n${item.content}`).join('\n\n');
        const instruction = mode === 'review' ? 'Avalie criticamente o material a seguir e forneça correções objetivas.' : 'Considere as contribuições anteriores e avance sua parte da tarefa.';
        messages.push({ role: 'user', content: `${instruction}\n\n${context}` });
        return messages;
    }

    async function executeAgent(agent, options, contributions, mode, finalOutput) {
        const selection = agent.modelSelection || options.selection;
        const conversation = options.conversationId ? app.state.conversations.find(item => item.id === options.conversationId) : null;
        const skillInstructions = app.skills ? app.skills.instructionsFor(conversation, agent) : '';
        const assignment = options.assignments?.find(item => item.agent === agent.name)?.task || '';
        const systemPrompt = [options.basePrompt, `Você é ${agent.name}. Função: ${agent.role || 'especialista'}.`, agent.prompt, skillInstructions, assignment ? `Tarefa definida pelo orquestrador: ${assignment}` : '', app.config.thinkingInstructions[options.thinkingMode || 'balanced']].filter(Boolean).join('\n\n');
        if (options.onStatus) options.onStatus(`${agent.name} está trabalhando…`);

        const result = await app.providers.complete({
            selection,
            messages: agentMessages(agent, options.messages, contributions, mode),
            systemPrompt,
            thinkingMode: options.thinkingMode,
            signal: options.signal,
            stream: finalOutput ? options.stream : false,
            allowTools: agent.allowTools,
            allowedTools: app.skills ? app.skills.allowedToolsFor(conversation, agent) : null,
            conversationId: options.conversationId,
            onToken: finalOutput ? options.onToken : undefined,
            onReasoning: finalOutput ? options.onReasoning : undefined,
            onReset: finalOutput ? options.onReset : undefined,
            onTool: trace => { if (options.onTrace) options.onTrace(trace); },
            onStatus: options.onStatus
        });

        const trace = { name: agent.name, role: agent.role || 'Agente', model: `${result.profile.name} · ${result.model}`, content: result.text, type: 'agent' };
        return { result, trace };
    }

    async function synthesize(options, contributions, mode) {
        if (options.onStatus) options.onStatus('Orquestrador consolidando as contribuições…');
        const labels = { chain: 'sequencial', parallel: 'paralela', review: 'revisão', orchestrator: 'planejada pelo orquestrador' };
        const reports = contributions.map((trace, index) => `### ${index + 1}. ${trace.name} — ${trace.role}\n${trace.content}`).join('\n\n');
        const systemPrompt = [options.basePrompt, 'Você é o orquestrador final. Consolide as contribuições dos especialistas em uma resposta única, coerente e útil. Resolva divergências, preserve informações sustentadas e não descreva o processo interno sem necessidade.', app.config.thinkingInstructions[options.thinkingMode || 'balanced']].filter(Boolean).join('\n\n');
        const messages = options.messages.map(message => ({ ...message }));
        messages.push({ role: 'user', content: `Use as contribuições da execução ${labels[mode]} para responder à solicitação original:\n\n${reports}` });

        const result = await app.providers.complete({
            selection: options.selection,
            messages,
            systemPrompt,
            thinkingMode: options.thinkingMode,
            signal: options.signal,
            stream: options.stream,
            allowTools: true,
            allowedTools: options.allowedTools,
            conversationId: options.conversationId,
            onToken: options.onToken,
            onReasoning: options.onReasoning,
            onReset: options.onReset,
            onTool: trace => { if (options.onTrace) options.onTrace(trace); },
            onStatus: options.onStatus
        });

        return { ...result, traces: [...contributions, ...(result.traces || [])] };
    }

    async function planWork(options, agents) {
        if (options.onStatus) options.onStatus('Orquestrador planejando a divisão das tarefas…');
        const roster = agents.map(agent => `- ${agent.name}: ${agent.role || 'especialista'}`).join('\n');
        const messages = options.messages.map(message => ({ ...message }));
        messages.push({ role: 'user', content: `Planeje como estes especialistas devem resolver a solicitação original:\n${roster}\n\nResponda somente com JSON no formato {"strategy":"parallel ou chain","assignments":[{"agent":"nome exato","task":"tarefa objetiva"}]}.` });
        const result = await app.providers.complete({ selection: options.selection, messages, systemPrompt: `${options.basePrompt}\n\nVocê planeja tarefas sem inventar fatos. Produza apenas JSON válido.`, thinkingMode: options.thinkingMode, signal: options.signal, stream: false, allowTools: false, conversationId: options.conversationId });
        const cleaned = String(result.text || '').replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
        const parsed = app.utils.safeJsonParse(cleaned, null);
        const assignments = Array.isArray(parsed?.assignments) ? parsed.assignments.filter(item => item && agents.some(agent => agent.name === item.agent)).map(item => ({ agent: String(item.agent), task: String(item.task || '').slice(0, 4000) })) : [];
        const strategy = parsed?.strategy === 'parallel' ? 'parallel' : 'chain';
        const trace = { name: 'Orquestrador', role: `Planejamento ${strategy === 'parallel' ? 'paralelo' : 'sequencial'}`, model: `${result.profile.name} · ${result.model}`, content: assignments.length ? assignments.map(item => `${item.agent}: ${item.task}`).join('\n') : String(result.text || ''), type: 'plan' };
        return { strategy, assignments, trace };
    }

    async function orchestrate(options) {
        const mode = options.mode || 'direct';
        const chosen = options.agents || selectedAgents();
        validate(mode, chosen);

        if (mode === 'direct') {
            return app.providers.complete({
                selection: options.selection,
                messages: options.messages,
                systemPrompt: [options.basePrompt, app.config.thinkingInstructions[options.thinkingMode || 'balanced']].filter(Boolean).join('\n\n'),
                thinkingMode: options.thinkingMode,
                signal: options.signal,
                stream: options.stream,
                allowTools: true,
                allowedTools: options.allowedTools,
                conversationId: options.conversationId,
                onToken: options.onToken,
                onReasoning: options.onReasoning,
                onReset: options.onReset,
                onTool: options.onTrace,
                onStatus: options.onStatus
            });
        }

        if (mode === 'agent') {
            const executed = await executeAgent(chosen[0], options, [], mode, true);
            return { ...executed.result, traces: [executed.trace, ...(executed.result.traces || [])] };
        }

        const contributions = [];
        let strategy = mode;
        let prepared = options;
        if (mode === 'orchestrator') {
            const plan = await planWork(options, chosen);
            strategy = plan.strategy;
            prepared = { ...options, assignments: plan.assignments };
            contributions.push(plan.trace);
            if (options.onTrace) options.onTrace(plan.trace);
        }

        if (strategy === 'parallel') {
            if (options.onStatus) options.onStatus(`${chosen.length} agentes trabalhando em paralelo…`);
            const completed = await Promise.all(chosen.map(agent => executeAgent(agent, prepared, mode === 'orchestrator' ? contributions : [], mode, false)));
            completed.forEach(item => { contributions.push(item.trace); if (options.onTrace) options.onTrace(item.trace); });
        } else {
            for (const agent of chosen) {
                if (options.signal?.aborted) throw new DOMException('Geração cancelada.', 'AbortError');
                const completed = await executeAgent(agent, prepared, contributions, mode, false);
                contributions.push(completed.trace);
                if (options.onTrace) options.onTrace(completed.trace);
            }
        }

        return synthesize(options, contributions, mode);
    }

    function exportAgent(agent) {
        const payload = { format: 'chatui-agent', version: app.config.version, exportedAt: new Date().toISOString(), agent };
        app.utils.download(`${app.utils.slug(agent.name)}-agent.json`, JSON.stringify(payload, null, 2), 'application/json');
    }

    function exportAll() {
        const payload = { format: 'chatui-agents', version: app.config.version, exportedAt: new Date().toISOString(), agents: app.state.agents };
        app.utils.download(`chatui-agents-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
        app.ui.toast('Agentes exportados.', 'success');
    }

    async function importFile(file) {
        if (!file) return null;
        if (file.size > 1024 * 1024) throw new Error('O arquivo ultrapassa 1 MB.');
        const source = await file.text();
        let candidate;
        try { candidate = JSON.parse(source); } catch { throw new Error('Arquivo JSON inválido.'); }
        const items = Array.isArray(candidate.agents) ? candidate.agents : Array.isArray(candidate) ? candidate : [candidate.agent || candidate];
        const valid = items.map(item => app.store.normalizeAgent(item)).filter(Boolean);
        if (!valid.length) throw new Error('O arquivo não contém agentes válidos.');
        const added = [];
        for (const item of valid) {
            if (app.state.agents.length >= app.config.maxAgentCount) break;
            if (app.state.agents.some(existing => existing.id === item.id)) item.id = app.utils.createId('agent');
            app.state.agents.push(item);
            added.push(item);
        }
        app.store.scheduleSave();
        return added;
    }

    app.agents = Object.freeze({ createDefaults, selectedAgents, validate, orchestrate, executeAgent, planWork, exportAgent, exportAll, importFile });
})(window);
