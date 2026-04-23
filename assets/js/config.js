/**
 * Configurações e constantes do sistema de chatbot.
 */

/* CONFIGURAÇÃO E CONSTANTES DO SISTEMA */
const CONFIG = {
		DEFAULT_MODEL: 'x-ai/grok-4.1-fast:free',
		DEFAULT_PROVIDER: 'openrouter',
		DEFAULT_TEMP: 0.5,
		DEFAULT_SYSTEM_PROMPT: 'Você é um assistente útil e direto.',
		STORAGE_KEY: 'chatbot-data',
		THEME_KEY: 'theme'
};

// Sugestões de modelos por provedor
const PROVIDER_MODELS = {
	openrouter: [
		'x-ai/grok-4.1-fast:free',
		'x-ai/grok-3-mini:free',
		'openai/gpt-oss-20b:free',
		'openai/o4-mini:free',
		'qwen/qwen3-8b:free',
		'qwen/qwen3-30b-a3b:free',
		'qwen/qwen3-coder:free',
		'meta-llama/llama-4-maverick:free',
		'meta-llama/llama-3.3-70b-instruct:free',
		'deepseek/deepseek-r1:free',
		'deepseek/deepseek-v3:free',
		'google/gemini-2.5-flash:free',
		'mistralai/mistral-nemo:free',
	],
	openai: [
		'gpt-4o',
		'gpt-4o-mini',
		'gpt-4.1',
		'gpt-4.1-mini',
		'o3',
		'o4-mini',
	],
	claude: [
		'claude-opus-4-5',
		'claude-sonnet-4-5',
		'claude-haiku-3-5',
		'claude-opus-4',
	],
	google: [
		'gemini-2.5-pro',
		'gemini-2.5-flash',
		'gemini-2.5-flash-lite',
		'gemini-2.0-flash',
		'gemini-2.0-flash-lite',
	],
	custom: []
};

// Mensagem de ajuda por provedor
const PROVIDER_INFO = {
	openrouter: 'Caso não tenha <a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer">um modelo</a> e <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">uma chave de API</a>, você pode obter gratuitamente com a <a href="https://openrouter.ai/" target="_blank" rel="noopener noreferrer">OpenRouter</a>.',
	openai: 'Acesse <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">platform.openai.com</a> para obter sua chave de API da OpenAI.',
	claude: 'Acesse <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer">console.anthropic.com</a> para obter sua chave de API da Anthropic (Claude).',
	google: 'Acesse <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a> para obter sua chave de API do Gemini.',
	custom: 'Informe a URL completa do endpoint compatível com a API OpenAI. A chave de API é opcional para provedores locais.'
};

// Configuração do Marked (Markdown Parser)
marked.setOptions({
	highlight: function(code, lang) {
		const language = highlight.getLanguage(lang) ? lang : 'plaintext';
		return highlight.highlight(code, { language }).value;
	},
	langPrefix: 'hljs language-',
	breaks: true, // Quebras de linha estilo GitHub
	gfm: true     // GitHub Flavored Markdown
});