/**
 * Lógica de integração com APIs de IA.
 */

/* LÓGICA DE API (INTEGRAÇÃO IA) */

/**
 * Busca resposta da IA via API
 * @param {Object} chat - Objeto do chat
 * @param {string} userMessage - Mensagem do usuário
 * @returns {Promise<string>} Resposta da IA
 */
async function fetchAIResponse(chat, userMessage) {
	const messages = chat.messages.map(m => ({ role: m.role, content: m.content }));

	let finalMessages = [...messages];
	// Adiciona prompt do sistema se existir e não for Google (Gemini trata diferente)
	if (chat.systemPrompt && chat.provider !== 'google') {
		if (finalMessages.length > 0 && finalMessages[0].role !== 'system') {
				finalMessages.unshift({ role: 'system', content: chat.systemPrompt });
		}
	}

	const apiKey = chat.apiKey;
	const model = chat.model;
	const temperature = chat.temperature;

	if (!apiKey && chat.provider !== 'custom') {
		throw new Error("Chave de API não configurada. Configure-a nas Opções (ícone lápis).");
	}

	try {
		let responseText = "";

		// Lógica para OpenAI e OpenRouter
		if (chat.provider === 'openai' || chat.provider === 'openrouter') {
			let url = 'https://api.openai.com/v1/chat/completions';
			let headers = {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${apiKey}`
			};

			if (chat.provider === 'openrouter') {
				url = 'https://openrouter.ai/api/v1/chat/completions';
				headers['HTTP-Referer'] = window.location.href;
				headers['X-Title'] = 'ChatbotUI Local';
			}

			const res = await fetch(url, {
				method: 'POST',
				headers: headers,
				body: JSON.stringify({
					model: model,
					messages: finalMessages,
					temperature: temperature
				})
			});

			if (!res.ok) {
				const errData = await res.json().catch(() => ({}));
				throw new Error(`Erro API (${res.status}): ${errData.error?.message || res.statusText}`);
			}

			const data = await res.json();
			responseText = data.choices[0]?.message?.content || "";

		// Lógica para Google Gemini
		} else if (chat.provider === 'google') {
			const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

			const contents = messages.map(m => ({
				role: m.role === 'user' ? 'user' : 'model',
				parts: [{ text: m.content }]
			})).filter(m => m.role !== 'system');

			let bodyPayload = {
					contents: contents,
					generationConfig: { temperature: temperature }
			};

			if (chat.systemPrompt) {
				bodyPayload.systemInstruction = { parts: [{ text: chat.systemPrompt }] };
			}

			const res = await fetch(url, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(bodyPayload)
			});

			if (!res.ok) {
				const errData = await res.json().catch(() => ({}));
				throw new Error(`Erro Google (${res.status}): ${errData.error?.message || res.statusText}`);
			}

			const data = await res.json();
			responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

		// Lógica para Claude (Anthropic)
		} else if (chat.provider === 'claude') {
			const url = 'https://api.anthropic.com/v1/messages';
			const anthropicMessages = messages.filter(m => m.role !== 'system');

			const res = await fetch(url, {
				method: 'POST',
				headers: {
					'x-api-key': apiKey,
					'anthropic-version': '2023-06-01',
					'content-type': 'application/json',
					'dangerously-allow-browser': 'true'
				},
				body: JSON.stringify({
					model: model,
					messages: anthropicMessages,
					max_tokens: 4096,
					system: chat.systemPrompt,
					temperature: temperature
				})
			});

			if (!res.ok) {
					const errData = await res.json().catch(() => ({}));
					throw new Error(`Erro Anthropic (${res.status}): ${errData.error?.message || "Erro desconhecido"}`);
			}

			const data = await res.json();
			responseText = data.content[0].text;

		// Lógica para Provedor Personalizado (compatível com OpenAI)
		} else if (chat.provider === 'custom') {
			const customUrl = chat.customUrl;
			if (!customUrl) {
				throw new Error("URL do provedor personalizado não configurada. Edite a conversa e informe a URL.");
			}

			const customHeaders = { 'Content-Type': 'application/json' };
			if (apiKey) {
				customHeaders['Authorization'] = `Bearer ${apiKey}`;
			}

			const res = await fetch(customUrl, {
				method: 'POST',
				headers: customHeaders,
				body: JSON.stringify({
					model,
					messages: finalMessages,
					temperature
				})
			});

			if (!res.ok) {
				const errData = await res.json().catch(() => ({}));
				throw new Error(`Erro API custom (${res.status}): ${errData.error?.message || res.statusText}`);
			}

			const data = await res.json();
			responseText = data.choices[0]?.message?.content || "";
		}

		return responseText;

	} catch (error) {
		console.error(error);
		throw error;
	}
}

/**
 * Traduz erros técnicos de API em mensagens legíveis para o usuário
 */
function formatApiError(error, chat) {
	const msg = error.message || '';

	// Erros de rede / conexão recusada
	if (msg === 'Failed to fetch' || msg.includes('NetworkError') || msg.includes('ERR_NAME_NOT_RESOLVED')) {
		const providerName = { openrouter: 'OpenRouter', openai: 'OpenAI', claude: 'Anthropic', google: 'Google', custom: 'Provedor personalizado' }[chat?.provider] || 'API';
		return `Não foi possível conectar ao ${providerName}. Verifique:\n• Sua conexão com a internet\n• Se a URL da API está correta${chat?.provider === 'custom' ? ' (provedor personalizado)' : ''}\n• Se o provedor não está bloqueado por CORS`;
	}

	// Timeout
	if (msg.includes('timeout') || msg.includes('AbortError')) {
		return 'A requisição demorou demais e foi cancelada. Tente novamente ou escolha um modelo mais rápido.';
	}

	// Erros HTTP já formatados pelos providers (contêm o status code)
	if (/Erro.+\(\d{3}\)/.test(msg)) {
		const status = msg.match(/\((\d{3})\)/)?.[1];
		const detail = msg.replace(/^Erro[^:]+:\s*/, '');
		const isOpenRouter = chat?.provider === 'openrouter';
		const hints = {
			'401': 'Chave de API inválida ou expirada. Verifique a chave nas configurações da conversa.',
			'403': 'Sem permissão para usar este modelo. A chave pode não ter acesso a ele.',
			'404': 'Modelo não encontrado. Verifique se o nome do modelo está correto.',
			'429': isOpenRouter
				? 'O modelo gratuito atingiu o limite de uso (cota do provedor upstream). Tente outro modelo gratuito ou aguarde alguns minutos.'
				: 'Limite de requisições atingido. Aguarde alguns instantes e tente novamente.',
			'500': 'Erro interno no servidor do provedor. Tente novamente em breve.',
			'502': 'Provedor indisponível (Bad Gateway). Tente novamente em breve.',
			'503': 'Serviço temporariamente indisponível. Tente novamente em breve.',
		};
		const hint = hints[status] ? `\n💡 ${hints[status]}` : '';
		return `HTTP ${status}: ${detail}${hint}`;
	}

	// URL não configurada (provedor custom)
	if (msg.includes('URL do provedor')) {
		return msg;
	}

	return msg || 'Erro desconhecido. Verifique o console do navegador para mais detalhes.';
}

/**
 * Função principal de envio de mensagem
 */
async function sendMessage() {
	if (isProcessing) return;

	const input = document.getElementById('message-input');
	const messageContent = input.value.trim();

	if (!messageContent || !currentChatId) return;

	const chat = chats.find(c => c.id === currentChatId);
	if (!chat) return;

	// Limpa input, reseta altura
	input.value = '';
	input.style.height = 'auto';

	// Adiciona mensagem do usuário
	addMessage('user', messageContent);
	scrollToBottom(); // Garante scroll após envio

	isProcessing = true;
	const messagesArea = document.getElementById('messages-area');

	// Adiciona indicador de "digitando" temporário
	const loadingWrapper = document.createElement('div');
	loadingWrapper.className = 'message-wrapper assistant';
	loadingWrapper.id = 'temp-loading-wrapper';
	loadingWrapper.innerHTML = `
		<div class="message assistant">
			<div class="message-role">Assistente</div>
			<div class="typing-indicator">
				<div class="typing-dot"></div>
				<div class="typing-dot"></div>
				<div class="typing-dot"></div>
			</div>
		</div>
	`;
	messagesArea.appendChild(loadingWrapper);
	scrollToBottom(); // Scroll para mostrar o loading

	try {
		const response = await fetchAIResponse(chat, messageContent);
		loadingWrapper.remove();
		addMessage('assistant', response);
	} catch (error) {
		loadingWrapper.remove();
		addMessage('system', `⚠️ ${formatApiError(error, chat)}`);
	} finally {
		isProcessing = false;
		scrollToBottom(); // Scroll final após resposta
	}
}