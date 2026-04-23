/**
 * Scripts principais para a interface de chatbot, incluindo gerenciamento de chats, API e UI.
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
  
  // Limpa input, reseta altura e contador de caracteres
  input.value = '';
  input.style.height = 'auto';
  const counter = document.getElementById('char-counter');
  if (counter) counter.textContent = '';
  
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
  const counter = document.getElementById('char-counter');
  if (counter) counter.textContent = this.value.length > 0 ? this.value.length : '';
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