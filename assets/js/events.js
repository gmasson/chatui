/**
 * Event listeners globais e interações da UI.
 */

// --- Search e Sidebar ---
document.getElementById('search-input').addEventListener('input', (e) => {
	const query = e.target.value.toLowerCase();
	const filtered = chats.filter(c => c.name.toLowerCase().includes(query));
	renderChatList(filtered);
});

document.getElementById('settings-button').addEventListener('click', (e) => {
	e.stopPropagation();
	document.getElementById('settings-dropdown').classList.toggle('active');
});

document.getElementById('clear-conversations').addEventListener('click', () => {
	if (confirm('Deseja realmente apagar TODAS as conversas?')) {
		chats = [];
		currentChatId = null;
		saveData();
		renderChatList();
		renderMessages();
	}
	document.getElementById('settings-dropdown').classList.remove('active');
});

// --- Importação e Exportação ---
document.getElementById('export-data').addEventListener('click', () => {
	const data = { chats, version: 1.1 };
	const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `chatbot-full-backup-${new Date().toISOString().slice(0,10)}.json`;
	a.click();
	URL.revokeObjectURL(url);
	document.getElementById('settings-dropdown').classList.remove('active');
});

document.getElementById('import-data').addEventListener('click', () => {
	document.getElementById('import-file-input').click();
	document.getElementById('settings-dropdown').classList.remove('active');
});

document.getElementById('import-file-input').addEventListener('change', (e) => {
	const file = e.target.files[0];
	if (!file) return;

	const reader = new FileReader();
	reader.onload = (event) => {
		try {
			const data = JSON.parse(event.target.result);
			if (data.chats && Array.isArray(data.chats)) {
				if (confirm('Isso substituirá seus chats atuais pelos do arquivo. Continuar?')) {
					chats = data.chats;
					currentChatId = null;
					saveData();
					renderChatList();
					renderMessages();
					alert('Importação concluída.');
				}
			} else {
				alert('Arquivo inválido.');
			}
		} catch (error) {
			alert('Erro na leitura do arquivo: ' + error.message);
		}
	};
	reader.readAsText(file);
	e.target.value = '';
});

// --- Event Listeners Globais ---
document.getElementById('send-button').addEventListener('click', sendMessage);
document.getElementById('message-input').addEventListener('keydown', (e) => {
	if (e.key === 'Enter' && !e.shiftKey) {
		e.preventDefault();
		sendMessage();
	}
});

document.getElementById('message-input').addEventListener('input', function() {
	this.style.height = 'auto';
	this.style.height = (this.scrollHeight < 200 ? this.scrollHeight : 200) + 'px';
});

document.getElementById('toggle-sidebar').addEventListener('click', (e) => {
	e.stopPropagation();
	document.getElementById('sidebar').classList.toggle('collapsed');
	document.getElementById('main-content').classList.toggle('expanded');
});

document.getElementById('close-sidebar-mobile').addEventListener('click', () => {
	document.getElementById('sidebar').classList.add('collapsed');
	document.getElementById('main-content').classList.add('expanded');
});

// Clique fora para fechar sidebar no mobile
document.getElementById('main-content').addEventListener('click', () => {
	if (window.innerWidth < 768 && !document.getElementById('sidebar').classList.contains('collapsed')) {
		document.getElementById('sidebar').classList.add('collapsed');
		document.getElementById('main-content').classList.add('expanded');
	}
});

// --- Tema ---
const themeToggle = document.getElementById('theme-toggle');
const darkIcon = document.getElementById('dark-icon');
const lightIcon = document.getElementById('light-icon');

themeToggle.addEventListener('click', () => {
	document.documentElement.classList.toggle('light');
	const isLight = document.documentElement.classList.contains('light');
	localStorage.setItem(CONFIG.THEME_KEY, isLight ? 'light' : 'dark');
	updateThemeIcons(isLight);
});

function updateThemeIcons(isLight) {
	if (isLight) {
		darkIcon.style.display = 'block';
		lightIcon.style.display = 'none';
	} else {
		darkIcon.style.display = 'none';
		lightIcon.style.display = 'block';
	}
}

document.getElementById('toggle-fullscreen').addEventListener('click', () => {
	if (!document.fullscreenElement) {
		document.documentElement.requestFullscreen().catch(e => console.log(e));
	} else {
		document.exitFullscreen().catch(e => console.log(e));
	}
});

// Fecha modais ao clicar fora
window.addEventListener('click', (e) => {
	const modals = ['chat-modal', 'config-modal'];
	modals.forEach(modalId => {
		const modal = document.getElementById(modalId);
		if (e.target === modal) {
			modal.style.display = 'none';
		}
	});
	if (!e.target.closest('#settings-button') && !e.target.closest('#settings-dropdown')) {
			document.getElementById('settings-dropdown').classList.remove('active');
	}
	if (!e.target.closest('#chat-actions-btn') && !e.target.closest('#chat-actions-dropdown')) {
		const dropdown = document.getElementById('chat-actions-dropdown');
		const btn = document.getElementById('chat-actions-btn');
		if (dropdown) dropdown.classList.remove('active');
		if (btn) btn.setAttribute('aria-expanded', 'false');
	}
});

// --- Scroll-to-bottom FAB ---
(function() {
	const chatContainer = document.getElementById('chat-container');
	const fab = document.getElementById('scroll-to-bottom-btn');
	if (!chatContainer || !fab) return;
	chatContainer.addEventListener('scroll', () => {
		const dist = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
		fab.style.display = dist > 150 ? 'flex' : 'none';
	});
	fab.addEventListener('click', () => {
		chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
	});
})();

// --- Atalhos de Teclado ---
document.addEventListener('keydown', (e) => {
	const tag = document.activeElement.tagName;
	const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

	// Escape: fecha modal ou dropdown aberto
	if (e.key === 'Escape') {
		['chat-modal', 'config-modal'].forEach(id => {
			const m = document.getElementById(id);
			if (m && m.style.display === 'flex') m.style.display = 'none';
		});
		document.getElementById('settings-dropdown').classList.remove('active');
		const cad = document.getElementById('chat-actions-dropdown');
		if (cad) cad.classList.remove('active');
	}

	// Ctrl+N / Cmd+N: nova conversa
	if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
		e.preventDefault();
		document.getElementById('new-chat-btn').click();
	}

	// /: foca no campo de mensagem (quando fora de inputs)
	if (e.key === '/' && !inInput) {
		e.preventDefault();
		document.getElementById('message-input').focus();
	}
});

// --- Limpar mensagens da conversa (modal de config) ---
document.getElementById('clear-messages-btn-modal').addEventListener('click', () => {
	if (!currentChatIdForConfig) return;
	const chat = chats.find(c => c.id === currentChatIdForConfig);
	if (!chat) return;
	if (confirm(`Apagar todas as mensagens de "${chat.name}"?\nAs configurações serão mantidas.`)) {
		chat.messages = [];
		saveData();
		if (currentChatId === currentChatIdForConfig) renderMessages();
		document.getElementById('config-modal').style.display = 'none';
		currentChatIdForConfig = null;
	}
});

// --- Chat actions dropdown (cabeçalho) ---
document.getElementById('chat-actions-btn').addEventListener('click', (e) => {
	e.stopPropagation();
	const dropdown = document.getElementById('chat-actions-dropdown');
	const btn = e.currentTarget;
	const isActive = dropdown.classList.toggle('active');
	btn.setAttribute('aria-expanded', isActive);
});

document.getElementById('open-chat-config-header').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	if (!currentChatId) { alert('Selecione uma conversa primeiro.'); return; }
	openConfigModal(currentChatId);
});

document.getElementById('rename-chat-header').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	if (!currentChatId) { alert('Selecione uma conversa primeiro.'); return; }
	const chat = chats.find(c => String(c.id) === String(currentChatId));
	if (!chat) return;
	const newName = prompt('Novo nome da conversa:', chat.name);
	if (newName && newName.trim()) {
		chat.name = newName.trim();
		saveData();
		renderChatList();
		updateChatBadge();
	}
});

document.getElementById('export-chat-md').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	exportCurrentChat('md');
});

document.getElementById('export-chat-txt').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	exportCurrentChat('txt');
});

document.getElementById('export-chat-json').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	exportCurrentChat('json');
});

document.getElementById('clear-chat-messages-header').addEventListener('click', () => {
	document.getElementById('chat-actions-dropdown').classList.remove('active');
	if (!currentChatId) { alert('Selecione uma conversa primeiro.'); return; }
	const chat = chats.find(c => String(c.id) === String(currentChatId));
	if (!chat) return;
	if (confirm(`Apagar todas as mensagens de "${chat.name}"?\nAs configurações serão mantidas.`)) {
		chat.messages = [];
		saveData();
		renderMessages();
	}
});

document.getElementById('font-size-toggle').addEventListener('click', cycleFontSize);