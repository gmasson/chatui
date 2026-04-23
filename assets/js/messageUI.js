/**
 * Interface do usuário para mensagens.
 */

/* INTERFACE DO USUÁRIO - MENSAGENS */

/**
 * Função auxiliar para rolar para a última mensagem
 */
function scrollToBottom() {
		const chatContainer = document.getElementById('chat-container');
		if (chatContainer) {
				setTimeout(() => {
						chatContainer.scrollTop = chatContainer.scrollHeight;
				}, 100); // Aumentado delay para garantir DOM pronto
		}
}

/**
 * Renderiza as mensagens da conversa atual
 */
function renderMessages() {
	const messagesArea = document.getElementById('messages-area');

	if (!currentChatId) {
		messagesArea.innerHTML = `
			<div class="empty-state">
				<h2>Bem-vindo!</h2>
				<p>Selecione ou crie uma nova conversa para começar.</p>
			</div>
		`;
		return;
	}

	const chat = chats.find(c => String(c.id) === String(currentChatId));
	if (!chat) {
		messagesArea.innerHTML = `
			<div class="empty-state">
				<h2>Chat não encontrado</h2>
				<p>A conversa selecionada foi removida ou corrompida. Crie uma nova.</p>
			</div>
		`;
		currentChatId = null;
		renderChatList();
		return;
	}

	messagesArea.innerHTML = '';

	if (chat.messages.length === 0) {
		messagesArea.innerHTML = `
			<div class="empty-state">
				<h2>${chat.name}</h2>
				<p>Modelo: ${chat.model} (${chat.provider})</p>
				<p>Comece a conversa enviando uma mensagem ou anexando arquivos.</p>
			</div>
		`;
		return;
	}

	chat.messages.forEach((msg, index) => {
		const wrapperDiv = document.createElement('div');
		wrapperDiv.classList.add('message-wrapper', msg.role);

		const messageDiv = document.createElement('div');
		messageDiv.classList.add('message', msg.role);

		const roleLabel = msg.role === 'user' ? 'Você' : (msg.role === 'system' ? 'Sistema' : 'Assistente');

		let contentHtml = '';
		if (msg.role === 'system') {
				contentHtml = msg.content;
		} else {
				try {
					// Parse Markdown e Sanitização
					const rawHtml = marked.parse(msg.content);
					contentHtml = DOMPurify.sanitize(rawHtml);
				} catch(e) {
					console.error("Erro no markdown", e);
					contentHtml = msg.content;
				}
		}

		const truncatedNotice = msg.truncated
			? `<div class="truncated-notice">⚠️ Mensagem muito longa — o conteúdo foi parcialmente salvo para não ultrapassar o limite do armazenamento local.</div>`
			: '';
		messageDiv.innerHTML = `
			<div class="message-role">${roleLabel}</div>
			<div class="message-content markdown-content">${contentHtml}</div>
			${truncatedNotice}
		`;

		// Adiciona botões de copiar em blocos de código
		if (msg.role !== 'system') addCopyButtonsToCodeBlocks(messageDiv);

		// Adiciona botões de ação (Copiar, TXT, MD) para mensagens não-sistema
		if (msg.role !== 'system') {
			const actionsDiv = document.createElement('div');
			actionsDiv.classList.add('message-actions');

			// Botão Copiar
			const btnCopy = document.createElement('button');
			btnCopy.className = 'action-btn';
			btnCopy.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Copiar`;
			btnCopy.onclick = () => {
					navigator.clipboard.writeText(msg.content).then(() => {
						const originalText = btnCopy.innerHTML;
						btnCopy.innerHTML = "Copiado!";
						setTimeout(() => btnCopy.innerHTML = originalText, 1500);
					});
			};

			// Botão Exportar TXT
			const btnTxt = document.createElement('button');
			btnTxt.className = 'action-btn';
			btnTxt.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg> .txt`;
			btnTxt.onclick = () => downloadFile(msg.content, `msg_${index}.txt`, 'text/plain');

			// Botão Exportar MD
			const btnMd = document.createElement('button');
			btnMd.className = 'action-btn';
			btnMd.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> .md`;
			btnMd.onclick = () => downloadFile(msg.content, `msg_${index}.md`, 'text/markdown');

			actionsDiv.appendChild(btnCopy);
			actionsDiv.appendChild(btnTxt);
			actionsDiv.appendChild(btnMd);

			wrapperDiv.appendChild(messageDiv);
			wrapperDiv.appendChild(actionsDiv);
		} else {
				wrapperDiv.appendChild(messageDiv);
		}

		messagesArea.appendChild(wrapperDiv);
	});

	scrollToBottom();
}

/**
 * Função para baixar conteúdo como arquivo
 * @param {string} content - Conteúdo do arquivo
 * @param {string} filename - Nome do arquivo
 * @param {string} mimeType - Tipo MIME do arquivo
 */
function downloadFile(content, filename, mimeType) {
		const blob = new Blob([content], { type: mimeType });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		URL.revokeObjectURL(url);
}

/**
 * Adiciona uma mensagem ao array de chats e salva
 * @param {string} role - Papel da mensagem (user, assistant, system)
 * @param {string} content - Conteúdo da mensagem
 */
function addMessage(role, content) {
	if (!currentChatId) return;
	const chat = chats.find(c => c.id === currentChatId);
	if (!chat) return;

	chat.messages.push({ role, content });
	saveData();
	renderMessages();
}