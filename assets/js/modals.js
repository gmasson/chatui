/**
 * Modais para criação e configuração de chats.
 */

// --- Modal e Criação de Chat ---
document.getElementById('new-chat-temperature-slider').addEventListener('input', (e) => {
		document.getElementById('new-chat-temperature-value').textContent = e.target.value;
});

document.getElementById('new-chat-btn').addEventListener('click', () => {
	// Reseta campos para o padrão
	document.getElementById('chat-name-input').value = 'Nova Conversa';
	document.getElementById('provider-select').value = CONFIG.DEFAULT_PROVIDER;
	document.getElementById('model-input').value = CONFIG.DEFAULT_MODEL;
	document.getElementById('api-key-input').value = '';
	document.getElementById('new-chat-custom-url-input').value = '';
	document.getElementById('new-chat-system-prompt').value = CONFIG.DEFAULT_SYSTEM_PROMPT;
	document.getElementById('new-chat-temperature-slider').value = CONFIG.DEFAULT_TEMP;
	document.getElementById('new-chat-temperature-value').textContent = CONFIG.DEFAULT_TEMP;

	const details = document.querySelector('#chat-modal details');
	if (details) details.removeAttribute('open');

	// Dispara change para atualizar datalist/info e ocultar campo URL
	document.getElementById('provider-select').dispatchEvent(new Event('change'));

	document.getElementById('chat-modal').style.display = 'flex';
	document.getElementById('chat-name-input').focus();
});

document.getElementById('cancel-chat-btn').addEventListener('click', () => {
	document.getElementById('chat-modal').style.display = 'none';
});

document.getElementById('create-chat-btn').addEventListener('click', () => {
	const name = document.getElementById('chat-name-input').value.trim() || 'Nova Conversa';
	const provider = document.getElementById('provider-select').value;
	const model = document.getElementById('model-input').value.trim();
	const apiKey = document.getElementById('api-key-input').value.trim();
	const customUrl = document.getElementById('new-chat-custom-url-input').value.trim();
	const systemPrompt = document.getElementById('new-chat-system-prompt').value;
	const temperature = parseFloat(document.getElementById('new-chat-temperature-slider').value);

	if (!model) { alert('Informe o modelo.'); return; }
	if (provider === 'custom' && !customUrl) { alert('Informe a URL da API para o provedor personalizado.'); return; }

	const newChat = {
		id: Date.now().toString(),
		name,
		provider,
		model,
		apiKey,
		customUrl,
		systemPrompt: systemPrompt,
		temperature: temperature,
		messages: []
	};

	chats.push(newChat);
	saveData();
	renderChatList();
	selectChat(newChat.id);
	document.getElementById('chat-modal').style.display = 'none';
});

// --- Configuração de Chat Existente ---
function openConfigModal(chatId) {
	const chat = chats.find(c => c.id === chatId);
	if (!chat) return;

	currentChatIdForConfig = chatId;

	document.getElementById('config-chat-name').value = chat.name;
	const providerSelect = document.getElementById('config-provider-select');
	providerSelect.value = chat.provider;
	if (!providerSelect.value) providerSelect.value = CONFIG.DEFAULT_PROVIDER;

	document.getElementById('config-model-input').value = chat.model;
	document.getElementById('config-api-key-input').value = chat.apiKey || '';
	document.getElementById('config-custom-url-input').value = chat.customUrl || '';
	document.getElementById('config-system-prompt').value = chat.systemPrompt || '';
	document.getElementById('config-temperature-slider').value = chat.temperature;
	document.getElementById('config-temperature-value').textContent = chat.temperature;

	// Atualiza visibilidade do campo URL e datalist
	providerSelect.dispatchEvent(new Event('change'));

	document.getElementById('config-modal').style.display = 'flex';
}

document.getElementById('config-temperature-slider').addEventListener('input', (e) => {
	document.getElementById('config-temperature-value').textContent = e.target.value;
});

document.getElementById('cancel-config-btn').addEventListener('click', () => {
	document.getElementById('config-modal').style.display = 'none';
	currentChatIdForConfig = null;
});

document.getElementById('save-config-btn').addEventListener('click', () => {
	if (!currentChatIdForConfig) return;

	const chat = chats.find(c => c.id === currentChatIdForConfig);
	if (!chat) return;

	chat.provider = document.getElementById('config-provider-select').value;
	chat.model = document.getElementById('config-model-input').value.trim();
	chat.apiKey = document.getElementById('config-api-key-input').value.trim();
	chat.customUrl = document.getElementById('config-custom-url-input').value.trim();
	chat.systemPrompt = document.getElementById('config-system-prompt').value;
	chat.temperature = parseFloat(document.getElementById('config-temperature-slider').value);

	if (chat.provider === 'custom' && !chat.customUrl) {
		alert('Informe a URL da API para o provedor personalizado.');
		return;
	}

	const newName = document.getElementById('config-chat-name').value.trim();
	if (newName) {
		chat.name = newName;
	}

	saveData();
	renderChatList();
	updateChatBadge();

	if (currentChatId === chat.id) {
		renderMessages();
	}

	document.getElementById('config-modal').style.display = 'none';
	currentChatIdForConfig = null;
});

document.getElementById('duplicate-chat-btn-modal').addEventListener('click', () => {
	if (!currentChatIdForConfig) return;

	const originalChat = chats.find(c => c.id === currentChatIdForConfig);
	if (!originalChat) return;

	const newChat = JSON.parse(JSON.stringify(originalChat));
	newChat.id = Date.now().toString();
	newChat.name = `${originalChat.name} (Cópia)`;

	chats.push(newChat);
	saveData();
	renderChatList();

	document.getElementById('config-modal').style.display = 'none';
	currentChatIdForConfig = null;

	selectChat(newChat.id);
	alert(`Chat duplicado como "${newChat.name}"`);
});

document.getElementById('delete-chat-btn-modal').addEventListener('click', () => {
	if (!currentChatIdForConfig) return;

	if (confirm('Tem certeza absoluta que deseja excluir esta conversa?')) {
		chats = chats.filter(c => c.id !== currentChatIdForConfig);
		if (currentChatId === currentChatIdForConfig) {
			currentChatId = null;
			document.getElementById('messages-area').innerHTML = `
				<div class="empty-state">
					<h2>Chat Excluído</h2>
				</div>
			`;
		}
		saveData();
		renderChatList();
		document.getElementById('config-modal').style.display = 'none';
		currentChatIdForConfig = null;
	}
});