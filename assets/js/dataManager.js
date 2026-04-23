/**
 * Gerenciamento de estado global e dados (LocalStorage).
 */

/* ESTADO GLOBAL */
let chats = [];
let currentChatId = null;
let currentChatIdForConfig = null;
let isProcessing = false;
let autoSaveInterval = null;

/* GERENCIAMENTO DE DADOS (LOCALSTORAGE) */

/**
 * Salva os dados atuais no LocalStorage com compressão automática
 */
function saveData() {
	try {
		// Sempre comprime: limita mensagens e trunca conteúdo longo
		const LIMIT = 50000;
		const compressedChats = chats.map(chat => ({
			...chat,
			messages: chat.messages
				.slice(-40) // Máx 40 mensagens recentes
				.map(msg => {
					if (msg.content.length > LIMIT) {
						return { ...msg, content: msg.content.slice(0, LIMIT), truncated: true };
					}
					const { truncated: _, ...clean } = msg; // remove flag obsoleta se existir
					return clean;
				})
		}));

		const data = { chats: compressedChats, version: '1.2' };
		localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(data));
		console.log('Dados salvos com sucesso (comprimidos)');
	} catch (e) {
		console.error('Erro crítico ao salvar dados:', e);
		alert('Erro ao salvar. Limpe cache/localStorage ou use Exportar backup.');
	}
}

/**
 * Carrega dados do LocalStorage com validação robusta
 */
function loadData() {
	try {
		const dataStr = localStorage.getItem(CONFIG.STORAGE_KEY);
		if (!dataStr) return;

		const data = JSON.parse(dataStr);
		if (!data.chats || !Array.isArray(data.chats)) {
			throw new Error('Estrutura inválida');
		}

		// Valida cada chat
		chats = data.chats.filter(chat =>
			chat.id && chat.name && Array.isArray(chat.messages)
		).map(chat => ({
			...chat,
			messages: Array.isArray(chat.messages) ? chat.messages : []
		}));

		console.log(`Carregados ${chats.length} chats`);
	} catch (e) {
		console.error('Erro ao carregar dados:', e);
		chats = [];
		localStorage.removeItem(CONFIG.STORAGE_KEY); // Limpa corrompido
		alert('Dados corrompidos removidos. Crie nova conversa.');
	}
}