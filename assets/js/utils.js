/**
 * Funções auxiliares de UI.
 */

/* UI HELPER FUNCTIONS */

// Atualiza o badge de modelo/provedor no cabeçalho
function updateChatBadge() {
	const badge = document.getElementById('chat-model-badge');
	if (!badge) return;
	if (!currentChatId) { badge.innerHTML = ''; return; }
	const chat = chats.find(c => String(c.id) === String(currentChatId));
	if (!chat) { badge.innerHTML = ''; return; }
	const providerLabels = { openrouter: 'OpenRouter', openai: 'OpenAI', claude: 'Claude', google: 'Gemini', custom: 'Custom' };
	const providerLabel = providerLabels[chat.provider] || chat.provider;
	badge.innerHTML = `<span class="badge-provider">${providerLabel}</span><span class="badge-sep">·</span><span class="badge-model" title="${chat.model}">${chat.model}</span>`;
}

// Adiciona botões de copiar em blocos de código dentro de um container
function addCopyButtonsToCodeBlocks(container) {
	container.querySelectorAll('pre').forEach(pre => {
		if (pre.querySelector('.copy-code-btn')) return;
		const btn = document.createElement('button');
		btn.className = 'copy-code-btn';
		btn.title = 'Copiar código';
		btn.setAttribute('aria-label', 'Copiar código');
		btn.textContent = 'Copiar';
		btn.addEventListener('click', () => {
			const code = pre.querySelector('code');
			const text = code ? code.innerText : pre.innerText;
			navigator.clipboard.writeText(text).then(() => {
				btn.textContent = 'Copiado!';
				setTimeout(() => btn.textContent = 'Copiar', 1500);
			});
		});
		pre.appendChild(btn);
	});
}

// Exporta a conversa atual em um formato específico
function exportCurrentChat(format) {
	if (!currentChatId) { alert('Nenhuma conversa ativa.'); return; }
	const chat = chats.find(c => String(c.id) === String(currentChatId));
	if (!chat || chat.messages.length === 0) { alert('Conversa vazia.'); return; }

	const filename = chat.name.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'conversa';

	if (format === 'json') {
		downloadFile(JSON.stringify(chat, null, 2), `${filename}.json`, 'application/json');
		return;
	}

	let content = `# ${chat.name}\n\n`;
	chat.messages.forEach(msg => {
		const role = msg.role === 'user' ? 'Você' : msg.role === 'assistant' ? 'Assistente' : 'Sistema';
		if (format === 'md') {
			content += `## ${role}\n\n${msg.content}\n\n---\n\n`;
		} else {
			content += `[${role}]\n${msg.content}\n\n---\n\n`;
		}
	});

	downloadFile(content, `${filename}.${format}`, format === 'md' ? 'text/markdown' : 'text/plain');
}

// Cicla entre tamanhos de fonte: normal → grande → pequeno → normal
function cycleFontSize() {
	const html = document.documentElement;
	if (html.classList.contains('font-lg')) {
		html.classList.replace('font-lg', 'font-sm');
		localStorage.setItem('font-size', 'font-sm');
	} else if (html.classList.contains('font-sm')) {
		html.classList.remove('font-sm');
		localStorage.removeItem('font-size');
	} else {
		html.classList.add('font-lg');
		localStorage.setItem('font-size', 'font-lg');
	}
	updateFontSizeLabel();
}

function updateFontSizeLabel() {
	const label = document.getElementById('font-size-label');
	if (!label) return;
	const html = document.documentElement;
	if (html.classList.contains('font-lg')) label.textContent = 'Fonte: Grande';
	else if (html.classList.contains('font-sm')) label.textContent = 'Fonte: Pequena';
	else label.textContent = 'Fonte: Normal';
}

// Atualiza datalist de modelos e visibilidade do campo URL ao trocar provedor
function setupProviderToggle(selectId, urlGroupId, urlInputId, datalistId, modelInputId, infoTextId) {
	const select = document.getElementById(selectId);
	const urlGroup = document.getElementById(urlGroupId);
	const datalist = document.getElementById(datalistId);
	const modelInput = document.getElementById(modelInputId);
	const infoText = infoTextId ? document.getElementById(infoTextId) : null;

	function applyProvider() {
		const provider = select.value;
		const isCustom = provider === 'custom';

		// Mostra/oculta campo URL
		urlGroup.style.display = isCustom ? '' : 'none';

		// Atualiza datalist
		const models = PROVIDER_MODELS[provider] || [];
		datalist.innerHTML = models.map(m => `<option value="${m}">`).join('');

		// Preenche modelo padrão se campo estiver vazio
		if (models.length > 0 && !modelInput.value.trim()) {
			modelInput.value = models[0];
		}

		// Atualiza texto de info
		if (infoText) {
			const info = PROVIDER_INFO[provider] || '';
			infoText.innerHTML = info ? `<p>${info}</p>` : '';
		}
	}

	select.addEventListener('change', applyProvider);
	// Aplica estado inicial
	applyProvider();
}

// Alternar visibilidade de senha
document.querySelectorAll('.toggle-password-btn').forEach(btn => {
	btn.addEventListener('click', (e) => {
		e.preventDefault();
		const targetId = btn.getAttribute('data-target');
		const input = document.getElementById(targetId);
		if (input) {
			if (input.type === 'password') {
				input.type = 'text';
				btn.style.opacity = '1';
			} else {
				input.type = 'password';
				btn.style.opacity = '';
			}
		}
	});
});