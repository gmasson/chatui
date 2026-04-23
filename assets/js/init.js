/**
 * Inicialização da aplicação.
 */

/* ==========================================
 * INICIALIZAÇÃO E AUTO-SAVE
 * ==========================================
 */

// Inicialização expandida
document.addEventListener('DOMContentLoaded', () => {
	loadData();
	renderChatList();
	renderMessages();

	// Inicializa toggles de provedor para os dois modais
	setupProviderToggle(
		'provider-select', 'new-chat-custom-url-group', 'new-chat-custom-url-input',
		'list-model-input', 'model-input', 'new-chat-info-text'
	);
	setupProviderToggle(
		'config-provider-select', 'config-custom-url-group', 'config-custom-url-input',
		'list-config-model-input', 'config-model-input', null
	);

	const savedTheme = localStorage.getItem(CONFIG.THEME_KEY);
	if (savedTheme === 'light') {
		document.documentElement.classList.add('light');
		updateThemeIcons(true);
	} else {
		updateThemeIcons(false);
	}

	// Restaura tamanho de fonte salvo
	const savedFontSize = localStorage.getItem('font-size');
	if (savedFontSize) document.documentElement.classList.add(savedFontSize);
	updateFontSizeLabel();

	if (window.innerWidth < 768) {
		document.getElementById('sidebar').classList.add('collapsed');
		document.getElementById('main-content').classList.add('expanded');
	}

	// Registrar Service Worker para PWA
	if ('serviceWorker' in navigator) {
		navigator.serviceWorker.register('/sw.js')
			.then(registration => {
				console.log('Service Worker registrado com sucesso:', registration);
			})
			.catch(error => {
				console.log('Falha ao registrar Service Worker:', error);
			});
	}

	// Auto-save a cada 30s
	autoSaveInterval = setInterval(saveData, 30000);

	// Save antes de fechar aba
	window.addEventListener('beforeunload', saveData);
});