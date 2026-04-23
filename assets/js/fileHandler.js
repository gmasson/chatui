/**
 * Manipulação de arquivos e anexos.
 */

/* MANIPULAÇÃO DE ARQUIVOS E ANEXOS */
const attachBtn = document.getElementById('attach-button');
const attachInput = document.getElementById('attachment-input');

attachBtn.addEventListener('click', () => {
	attachInput.click();
});

attachInput.addEventListener('change', async (e) => {
	const files = e.target.files;
	if (!files || files.length === 0) return;

	const textarea = document.getElementById('message-input');

	for (let i = 0; i < files.length; i++) {
		const file = files[i];
		try {
				const text = await readFileAsText(file);
				const ext = file.name.split('.').pop().toLowerCase() || 'txt';

				if (textarea.value.trim().length > 0) {
					textarea.value += '\n\n';
				}

				// Formata como bloco de código markdown
				textarea.value += `**Arquivo: ${file.name}**\n\`\`\`${ext}\n${text}\n\`\`\``;

				// Auto ajuste altura
				textarea.style.height = 'auto';
				textarea.style.height = (textarea.scrollHeight < 200 ? textarea.scrollHeight : 200) + 'px';

		} catch (err) {
				alert(`Erro ao ler arquivo ${file.name}: ${err.message}`);
		}
	}
	attachInput.value = '';
	textarea.focus();
});

/**
 * Lê arquivo como texto
 * @param {File} file - Arquivo a ser lido
 * @returns {Promise<string>} Conteúdo do arquivo
 */
function readFileAsText(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = (e) => resolve(e.target.result);
		reader.onerror = (e) => reject(new Error("Falha ao ler arquivo"));
		reader.readAsText(file);
	});
}