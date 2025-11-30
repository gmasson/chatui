/**
 * Scripts principais para a interface de chatbot, incluindo gerenciamento de chats, API e UI.
 */

/* * ==========================================
  * CONFIGURAÇÃO E CONSTANTES DO SISTEMA
  * ==========================================
  */
const CONFIG = {
    DEFAULT_MODEL: 'x-ai/grok-4.1-fast:free',
    DEFAULT_PROVIDER: 'openrouter',
    DEFAULT_TEMP: 0.5,
    DEFAULT_SYSTEM_PROMPT: 'Você é um assistente útil e direto.',
    STORAGE_KEY: 'chatbot-data',
    THEME_KEY: 'theme'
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

/* * ==========================================
  * ESTADO GLOBAL
  * ==========================================
  */
let chats = [];
let currentChatId = null;
let currentChatIdForConfig = null;
let isProcessing = false;

/* * ==========================================
  * GERENCIAMENTO DE DADOS (LOCALSTORAGE)
  * ==========================================
  */

/**
 * Salva os dados atuais no LocalStorage com compressão automática
 */
function saveData() {
  try {
    // Sempre comprime: limita mensagens e trunca conteúdo longo
    const compressedChats = chats.map(chat => ({
      ...chat,
      messages: chat.messages
        .slice(-30) // Máx 30 mensagens recentes
        .map(msg => ({
          ...msg,
          content: msg.content.length > 10000 ? msg.content.slice(0, 10000) + '\n\n[Conteúdo truncado...]' : msg.content
        }))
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

/* * ==========================================
  * INTERFACE DO USUÁRIO - LISTA DE CHATS
  * ==========================================
  */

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
      <svg class="conversation-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
      </svg>
      <span class="conversation-title">${chat.name}</span>
    `;
    
    // Cria o botão de opções (três pontinhos)
    const optionsBtn = document.createElement('button');
    optionsBtn.classList.add('chat-options-btn');
    optionsBtn.innerHTML = `
      <svg width="1.2rem" height="1.2rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="1"></circle>
        <circle cx="12" cy="5" r="1"></circle>
        <circle cx="12" cy="19" r="1"></circle>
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
  renderChatList(); // Re-renderiza para marcar classe .active
  renderMessages();
  
  // Fecha sidebar em mobile
  if (window.innerWidth < 768) {
    document.getElementById('sidebar').classList.add('collapsed');
    document.getElementById('main-content').classList.add('expanded');
  }
}

/* * ==========================================
  * INTERFACE DO USUÁRIO - MENSAGENS
  * ==========================================
  */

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
    
    messageDiv.innerHTML = `
      <div class="message-role">${roleLabel}</div>
      <div class="message-content markdown-content">${contentHtml}</div>
    `;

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

/* * ==========================================
  * LÓGICA DE API (INTEGRAÇÃO IA)
  * ==========================================
  */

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

  if (!apiKey) {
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
    }

    return responseText;

  } catch (error) {
    console.error(error);
    throw error;
  }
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
  
  // Limpa input e reseta altura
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
    addMessage('system', `Erro: ${error.message}`);
  } finally {
    isProcessing = false;
    scrollToBottom(); // Scroll final após resposta
  }
}

/* * ==========================================
  * MANIPULAÇÃO DE ARQUIVOS E ANEXOS
  * ==========================================
  */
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

/* * ==========================================
  * UI HELPER FUNCTIONS
  * ==========================================
  */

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
  document.getElementById('new-chat-system-prompt').value = CONFIG.DEFAULT_SYSTEM_PROMPT;
  document.getElementById('new-chat-temperature-slider').value = CONFIG.DEFAULT_TEMP;
  document.getElementById('new-chat-temperature-value').textContent = CONFIG.DEFAULT_TEMP;
  
  const details = document.querySelector('#chat-modal details');
  if (details) details.removeAttribute('open');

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
  const systemPrompt = document.getElementById('new-chat-system-prompt').value;
  const temperature = parseFloat(document.getElementById('new-chat-temperature-slider').value);
  
  if (!model) { alert('Informe o modelo.'); return; }
  
  const newChat = {
    id: Date.now().toString(),
    name,
    provider,
    model,
    apiKey,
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
  document.getElementById('config-system-prompt').value = chat.systemPrompt || '';
  document.getElementById('config-temperature-slider').value = chat.temperature;
  document.getElementById('config-temperature-value').textContent = chat.temperature;
  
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
  chat.systemPrompt = document.getElementById('config-system-prompt').value;
  chat.temperature = parseFloat(document.getElementById('config-temperature-slider').value);
  
  const newName = document.getElementById('config-chat-name').value.trim();
  if (newName) {
    chat.name = newName;
  }
  
  saveData();
  renderChatList();
  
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
});

/* * ==========================================
 * INICIALIZAÇÃO E AUTO-SAVE
 * ==========================================
 */

// Inicialização expandida
document.addEventListener('DOMContentLoaded', () => {
  loadData();
  renderChatList();
  renderMessages();
  
  const savedTheme = localStorage.getItem(CONFIG.THEME_KEY);
  if (savedTheme === 'light') {
    document.documentElement.classList.add('light');
    updateThemeIcons(true);
  } else {
    updateThemeIcons(false);
  }
  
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