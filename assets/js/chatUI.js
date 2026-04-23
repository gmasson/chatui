/**
 * Interface do usuário para lista de chats.
 */

/* INTERFACE DO USUÁRIO - LISTA DE CHATS */

/**
 * Renderiza a lista de conversas na barra lateral
 * @param {Array} filteredChats - Lista filtrada de chats (opcional)
 */
function renderChatList(filteredChats = null) {
	const conversationList = document.getElementById('conversation-list');
	conversationList.innerHTML = '';
	const list = filteredChats || chats;

	// Inverte para mostrar os mais recentes primeiro
	const displayList = list.slice().reverse();

	displayList.forEach(chat => {
		// Cria o container do item da conversa
		const chatItem = document.createElement('div');
		chatItem.classList.add('conversation-item');
		if (chat.id === currentChatId) {
			chatItem.classList.add('active');
		}
		chatItem.dataset.chatId = chat.id;

		// EVENT LISTENER DE CLIQUE PRINCIPAL
		// Agora o clique em qualquer parte do botão abre o chat
		chatItem.addEventListener('click', () => {
			selectChat(chat.id);
		});

		// Cria a parte de informações (ícone + título)
		const chatInfo = document.createElement('div');
		chatInfo.classList.add('chat-info');
		chatInfo.innerHTML = `
			<svg class="conversation-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
			</svg>
			<span class="conversation-title">${chat.name}</span>
		`;

		// Cria o botão de opções (três pontinhos)
		const optionsBtn = document.createElement('button');
		optionsBtn.classList.add('chat-options-btn');
		optionsBtn.title = 'Opções da conversa';
		optionsBtn.setAttribute('aria-label', 'Opções da conversa');
		optionsBtn.innerHTML = `
			<svg width="1.2rem" height="1.2rem" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
				<circle cx="12" cy="5" r="1.5"/>
				<circle cx="12" cy="12" r="1.5"/>
				<circle cx="12" cy="19" r="1.5"/>
			</svg>
		`;

		// Impede que o clique no botão de opções abra o chat
		optionsBtn.addEventListener('click', (e) => {
			e.stopPropagation(); // IMPORTANTE: Para a propagação do clique para o pai
			openConfigModal(chat.id);
		});

		chatItem.appendChild(chatInfo);
		chatItem.appendChild(optionsBtn);
		conversationList.appendChild(chatItem);
	});
}

/**
 * Seleciona uma conversa e renderiza a UI
 * @param {string} chatId - ID da conversa a selecionar
 */
function selectChat(chatId) {
	currentChatId = chatId;
	// Atualiza apenas a classe .active sem reconstruir toda a lista
	document.querySelectorAll('.conversation-item').forEach(el => {
		el.classList.toggle('active', el.dataset.chatId === chatId);
	});
	renderMessages();
	updateChatBadge();

	// Fecha sidebar em mobile
	if (window.innerWidth < 768) {
		document.getElementById('sidebar').classList.add('collapsed');
		document.getElementById('main-content').classList.add('expanded');
	}
}