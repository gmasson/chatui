/* Skills declarativas, importação SKILL.md e perfis reutilizáveis de conversa. */
(function initializeSkills(global) {
    'use strict';

    const app = global.ChatUI;
    const { element, clear } = app.utils;

    function createDefaults() {
        const workspaceTools = ['create_folder', 'write_file', 'read_file', 'update_file', 'delete_file', 'list_files', 'search_files', 'export_zip'];
        return [
            { name: 'Desenvolvimento web sem dependências', description: 'Cria sites completos com HTML5 semântico, CSS3 e JavaScript puro.', trigger: 'site, landing page, html, css, javascript', instructions: 'Crie projetos completos em HTML5, CSS3 e JavaScript puro. Nunca exija Node.js, npm, Composer, build, frameworks, pacotes externos ou instalação. Priorize acessibilidade, desempenho, SEO, segurança e funcionamento direto por file://. Use as ferramentas do workspace para criar cada arquivo real.', allowedTools: workspaceTools },
            { name: 'Projetos e arquivos', description: 'Organiza pastas, cria arquivos e prepara entregas ZIP.', trigger: 'arquivo, pasta, projeto, zip', instructions: 'Organize a entrega em uma estrutura coerente. Crie arquivos reais com write_file, consulte versões existentes com read_file e finalize descrevendo a estrutura. O download ZIP deve permanecer disponível na interface.', allowedTools: workspaceTools },
            { name: 'Revisão e segurança', description: 'Verifica falhas, inconsistências, acessibilidade e riscos.', trigger: 'revisar, segurança, auditoria, corrigir', instructions: 'Revise o material com rigor. Identifique XSS, injeção, vazamento de credenciais, path traversal, problemas de acessibilidade, regressões e fatos não sustentados. Corrija arquivos quando apropriado.', allowedTools: [...workspaceTools, 'sha256', 'json_format'] },
            { name: 'SEO e conteúdo', description: 'Planeja conteúdos úteis, títulos, estrutura e otimização sem promessas inventadas.', trigger: 'seo, artigo, blog, conteúdo', instructions: 'Escreva para pessoas antes de mecanismos de busca. Use títulos descritivos, HTML semântico, intenção de busca, escaneabilidade e informações verificáveis. Não invente estatísticas, preços, disponibilidade ou referências.', allowedTools: ['write_file', 'read_file', 'update_file', 'list_files', 'text_stats', 'slugify'] },
            { name: 'Análise objetiva', description: 'Compara alternativas, identifica restrições e comunica conclusões.', trigger: 'analise, compare, estratégia', instructions: 'Diferencie fatos, hipóteses e interpretações. Compare alternativas, explicite limitações relevantes e apresente recomendações práticas sem afirmar informações não verificadas.', allowedTools: ['calculate', 'datetime', 'json_format', 'text_stats'] },
            { name: 'Redação direta', description: 'Ajusta tom, clareza, gramática e chamadas para ação.', trigger: 'texto, legenda, email, copy', instructions: 'Use frases curtas, voz ativa, linguagem inclusiva e parágrafos enxutos. Evite clichês, afirmações inventadas e promessas enganosas. Ajuste o texto ao objetivo e ao público.', allowedTools: ['text_stats', 'case_convert', 'write_file'] }
        ].map(skill => app.store.normalizeSkill({ ...skill, id: app.utils.createId('skill'), enabled: true }));
    }

    function createDefaultTemplates() {
        const find = name => app.state?.skills.find(skill => skill.name === name)?.id;
        return [
            { name: 'Desenvolvimento web estático', instructions: 'Atue como uma pessoa desenvolvedora experiente. Entregue projetos completos com HTML5, CSS3 e JavaScript puro, sem Node.js, Composer, dependências, instalação ou servidor obrigatório.', skillIds: [find('Desenvolvimento web sem dependências'), find('Projetos e arquivos')].filter(Boolean) },
            { name: 'Revisão de código e segurança', instructions: 'Revise o código de maneira objetiva, identifique riscos verificáveis e aplique correções seguras.', skillIds: [find('Revisão e segurança')].filter(Boolean) },
            { name: 'Conteúdo e SEO', instructions: 'Produza conteúdo preciso, útil, direto e otimizado para a intenção de busca, sem inventar fatos.', skillIds: [find('SEO e conteúdo'), find('Redação direta')].filter(Boolean) }
        ].map(item => app.store.normalizePromptTemplate({ ...item, id: app.utils.createId('template') }));
    }

    function byIds(ids) {
        const selected = new Set(Array.isArray(ids) ? ids : []);
        return app.state.skills.filter(skill => skill.enabled && selected.has(skill.id));
    }

    function activeFor(conversation, agent) {
        return byIds([...new Set([...(conversation?.skillIds || []), ...(agent?.skillIds || [])])]);
    }

    function instructionsFor(conversation, agent) {
        return activeFor(conversation, agent).map(skill => `### Skill: ${skill.name}\n${skill.instructions}`).filter(Boolean).join('\n\n');
    }

    function allowedToolsFor(conversation, agent) {
        const selected = activeFor(conversation, agent);
        if (!selected.length) return null;
        const permitted = [...new Set(selected.flatMap(skill => skill.allowedTools || []))];
        return permitted.length ? permitted : null;
    }

    function parseMarkdown(source, filename) {
        const text = String(source || '').replace(/^\uFEFF/, '');
        const metadata = {};
        let instructions = text.trim();
        const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
        if (match) {
            match[1].split(/\r?\n/).forEach(line => {
                const separator = line.indexOf(':');
                if (separator < 1) return;
                const key = line.slice(0, separator).trim().toLowerCase();
                metadata[key] = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
            });
            instructions = text.slice(match[0].length).trim();
        }
        const heading = instructions.match(/^#\s+(.+)$/m)?.[1];
        const fallback = String(filename || 'Skill importada').replace(/\.md$/i, '').replace(/[-_]+/g, ' ');
        const allowedTools = String(metadata.tools || metadata.allowed_tools || '').split(',').map(item => item.trim()).filter(Boolean);
        return app.store.normalizeSkill({ name: metadata.name || heading || fallback, description: metadata.description || 'Skill importada de um arquivo Markdown.', trigger: metadata.trigger || '', instructions, allowedTools, enabled: true });
    }

    function toMarkdown(skill) {
        const quote = value => JSON.stringify(String(value || ''));
        return `---\nname: ${quote(skill.name)}\ndescription: ${quote(skill.description)}\ntrigger: ${quote(skill.trigger)}\ntools: ${quote(skill.allowedTools.join(', '))}\n---\n\n${skill.instructions}\n`;
    }

    function render() {
        const container = document.getElementById('skill-list');
        if (!container) return;
        clear(container);
        if (!app.state.skills.length) { container.append(element('p', { className: 'empty-card', text: 'Nenhuma skill cadastrada.' })); return; }
        app.state.skills.forEach(skill => {
            const card = element('article', { className: `entity-card${skill.enabled ? '' : ' is-disabled'}` });
            const copy = element('div', { className: 'entity-copy' }, element('h3', { text: skill.name }), element('p', { text: skill.description || 'Sem descrição.' }));
            const tags = element('div', { className: 'entity-tags' }, element('span', { className: 'entity-tag', text: skill.enabled ? 'Ativa' : 'Desativada' }), element('span', { className: 'entity-tag', text: skill.allowedTools.length ? `${skill.allowedTools.length} ferramentas` : 'Instruções' }));
            copy.append(tags);
            const actions = element('div', { className: 'entity-actions' });
            const toggle = element('button', { className: 'icon-button', type: 'button', title: skill.enabled ? 'Desativar' : 'Ativar', text: skill.enabled ? '◉' : '○' });
            toggle.addEventListener('click', () => { skill.enabled = !skill.enabled; app.store.scheduleSave(); render(); });
            const edit = element('button', { className: 'icon-button', type: 'button', title: 'Editar skill', text: '✎' });
            edit.addEventListener('click', () => openEditor(skill.id));
            const download = element('button', { className: 'icon-button', type: 'button', title: 'Baixar SKILL.md', text: '↓' });
            download.addEventListener('click', () => app.utils.download(`${app.utils.slug(skill.name)}-SKILL.md`, toMarkdown(skill), 'text/markdown;charset=utf-8'));
            const deletion = element('button', { className: 'icon-button danger-text', type: 'button', title: 'Excluir skill', text: '×' });
            deletion.addEventListener('click', () => remove(skill.id));
            actions.append(toggle, edit, download, deletion);
            card.append(copy, actions);
            container.append(card);
        });
    }

    function open() { render(); app.ui.openDialog('skills-dialog'); }

    function toolsChecklist(containerId, selected) {
        const container = clear(document.getElementById(containerId));
        const chosen = new Set(selected || []);
        app.tools.registry.filter(tool => tool.ai).forEach(tool => {
            const check = element('input', { type: 'checkbox', value: tool.id, checked: chosen.has(tool.id) });
            container.append(element('label', { className: 'permission-choice' }, check, element('span', { text: tool.name })));
        });
    }

    function skillChecklist(containerId, selected) {
        const container = document.getElementById(containerId);
        if (!container) return;
        clear(container);
        const chosen = new Set(selected || []);
        const available = app.state.skills.filter(skill => skill.enabled);
        if (!available.length) { container.append(element('small', { className: 'muted-copy', text: 'Cadastre uma skill para associá-la.' })); return; }
        available.forEach(skill => {
            const check = element('input', { type: 'checkbox', value: skill.id, checked: chosen.has(skill.id) });
            container.append(element('label', { className: 'skill-choice' }, check, element('span', { text: skill.name })));
        });
    }

    function checkedValues(containerId) {
        return Array.from(document.getElementById(containerId)?.querySelectorAll('input') || []).filter(input => input.checked).map(input => input.value);
    }

    function openEditor(id) {
        const skill = app.state.skills.find(item => item.id === id);
        document.getElementById('skill-editor-title').textContent = skill ? 'Editar skill' : 'Criar skill';
        document.getElementById('skill-id').value = skill?.id || '';
        document.getElementById('skill-name').value = skill?.name || '';
        document.getElementById('skill-description').value = skill?.description || '';
        document.getElementById('skill-trigger').value = skill?.trigger || '';
        document.getElementById('skill-instructions').value = skill?.instructions || '';
        document.getElementById('skill-enabled').checked = skill?.enabled !== false;
        toolsChecklist('skill-tool-permissions', skill?.allowedTools || []);
        app.ui.openDialog('skill-editor-dialog');
    }

    function save() {
        const id = document.getElementById('skill-id').value || app.utils.createId('skill');
        const existing = app.state.skills.find(item => item.id === id);
        const skill = app.store.normalizeSkill({ id, name: document.getElementById('skill-name').value, description: document.getElementById('skill-description').value, trigger: document.getElementById('skill-trigger').value, instructions: document.getElementById('skill-instructions').value, allowedTools: checkedValues('skill-tool-permissions'), enabled: document.getElementById('skill-enabled').checked, createdAt: existing?.createdAt });
        if (!skill || !skill.instructions) { app.ui.toast('Informe o nome e as instruções da skill.', 'error'); return; }
        if (!existing && app.state.skills.length >= app.config.maxSkillCount) { app.ui.toast('Limite de skills atingido.', 'error'); return; }
        if (existing) Object.assign(existing, skill);
        else app.state.skills.push(skill);
        app.store.scheduleSave();
        render();
        app.ui.closeDialog('skill-editor-dialog');
        app.ui.toast(`Skill ${skill.name} salva.`, 'success');
    }

    function remove(id) {
        const skill = app.state.skills.find(item => item.id === id);
        if (!skill || !global.confirm(`Excluir a skill "${skill.name}"?`)) return;
        app.state.skills = app.state.skills.filter(item => item.id !== id);
        app.state.conversations.forEach(conversation => { conversation.skillIds = conversation.skillIds.filter(value => value !== id); });
        app.state.agents.forEach(agent => { agent.skillIds = (agent.skillIds || []).filter(value => value !== id); });
        app.state.promptTemplates.forEach(template => { template.skillIds = template.skillIds.filter(value => value !== id); });
        app.store.scheduleSave();
        render();
    }

    async function importFile(file) {
        if (!file) return null;
        if (file.size > 1024 * 1024) throw new Error('O arquivo da skill ultrapassa 1 MB.');
        const source = await file.text();
        const skill = file.name.toLowerCase().endsWith('.json') ? app.store.normalizeSkill(JSON.parse(source)) : parseMarkdown(source, file.name);
        if (!skill || !skill.instructions) throw new Error('O arquivo não contém uma skill válida.');
        if (app.state.skills.length >= app.config.maxSkillCount) throw new Error('Limite de skills atingido.');
        skill.id = app.utils.createId('skill');
        app.state.skills.push(skill);
        app.store.scheduleSave();
        render();
        return skill;
    }

    function renderTemplates() {
        const select = clear(document.getElementById('conversation-template'));
        select.append(element('option', { value: '', text: 'Selecionar perfil reutilizável…' }));
        app.state.promptTemplates.forEach(template => select.append(element('option', { value: template.id, text: template.name })));
    }

    function applyTemplate(id) {
        const template = app.state.promptTemplates.find(item => item.id === id);
        if (!template) return;
        document.getElementById('conversation-prompt').value = template.instructions;
        skillChecklist('conversation-skills', template.skillIds);
    }

    function saveTemplate() {
        const name = global.prompt('Nome do perfil reutilizável:');
        if (!name?.trim()) return;
        const template = app.store.normalizePromptTemplate({ name, instructions: document.getElementById('conversation-prompt').value, skillIds: checkedValues('conversation-skills') });
        if (!template) return;
        app.state.promptTemplates.push(template);
        app.store.scheduleSave();
        renderTemplates();
        document.getElementById('conversation-template').value = template.id;
        app.ui.toast('Perfil reutilizável salvo.', 'success');
    }

    function deleteTemplate() {
        const id = document.getElementById('conversation-template').value;
        const template = app.state.promptTemplates.find(item => item.id === id);
        if (!template || !global.confirm(`Excluir o perfil "${template.name}"?`)) return;
        app.state.promptTemplates = app.state.promptTemplates.filter(item => item.id !== id);
        app.store.scheduleSave();
        renderTemplates();
    }

    function bindEvents() {
        document.getElementById('open-skills').addEventListener('click', open);
        document.getElementById('add-skill').addEventListener('click', () => openEditor());
        document.getElementById('save-skill').addEventListener('click', save);
        document.getElementById('import-skill').addEventListener('click', () => document.getElementById('skill-import-input').click());
        document.getElementById('skill-import-input').addEventListener('change', async event => { try { const skill = await importFile(event.target.files[0]); if (skill) app.ui.toast(`Skill ${skill.name} importada.`, 'success'); } catch (error) { app.ui.toast(error.message, 'error'); } event.target.value = ''; });
        document.getElementById('conversation-template').addEventListener('change', event => applyTemplate(event.target.value));
        document.getElementById('save-conversation-template').addEventListener('click', saveTemplate);
        document.getElementById('delete-conversation-template').addEventListener('click', deleteTemplate);
    }

    app.skills = Object.freeze({ createDefaults, createDefaultTemplates, byIds, activeFor, instructionsFor, allowedToolsFor, parseMarkdown, toMarkdown, render, open, openEditor, save, remove, importFile, skillChecklist, checkedValues, renderTemplates, applyTemplate, saveTemplate, deleteTemplate, bindEvents });
})(window);
