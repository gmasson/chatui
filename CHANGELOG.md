# Histórico de alterações

## 0.9.0

### Execução direta

- Aplicação e documentação funcionam sem Node.js, npm, Composer, Python, build ou instalação.
- Migração transparente dos dados da versão 0.8, sem trocar as chaves de armazenamento.

### Provedores

- Provedor dedicado OpenCode Go com seleção automática ou explícita de protocolo por modelo.
- Suporte às APIs Chat Completions, Anthropic Messages, Responses e Gemini.
- Processamento de streaming, chamadas de ferramentas e resumos oficiais na API Responses.
- Exemplo opcional de Worker CORS configurável diretamente pelo painel Cloudflare.

### Projetos e arquivos

- Workspace independente por conversa, com pastas, arquivos, importação e edição.
- Versionamento automático, restauração de versões e lixeira recuperável.
- Geração de arquivos pela IA, cartões de download e exportação ZIP em JavaScript puro.
- Validação de caminhos, limites de armazenamento e proteção contra path traversal.

### Skills, agentes e interface

- Skills reutilizáveis com instruções, ferramentas autorizadas e importação de SKILL.md.
- Perfis de conversa reutilizáveis e skills associadas a conversas e agentes.
- Modo Orquestrador com planejamento, distribuição de tarefas e consolidação.
- Interface de mensageiro com lista de conversas, prévias, balões e painel responsivo.

## 0.8.0

### Arquitetura

- Aplicação estática reorganizada em nove módulos JavaScript sem dependências externas.
- Remoção dos scripts Marked, DOMPurify e Highlight.js carregados por CDN.
- Persistência principal em IndexedDB e fallback para localStorage.
- Migração automática de conversas e credenciais da versão 0.7.
- Manifesto e service worker opcionais para hospedagem HTTPS.

### Provedores e conversas

- Credenciais e modelos configurados globalmente.
- Alternância de provedor e modelo em cada mensagem.
- Adaptadores para OpenAI-compatible, Anthropic Messages e Google Gemini.
- Streaming SSE, cancelamento, timeout e mensagens de erro contextualizadas.
- Histórico completo, sem exclusão silenciosa de mensagens.
- Conversas fixadas, busca por conteúdo, edição, regeneração e exportação.

### Agentes e ferramentas

- Agentes com instruções, modelo e permissões independentes.
- Orquestração individual, sequencial, paralela e com revisão.
- Exibição das etapas executadas pelos agentes e ferramentas.
- 22 ferramentas locais com suporte seletivo a function calling.
- Modos rápido, equilibrado e aprofundado.

### Interface e segurança

- Layout responsivo reconstruído para desktop e celular.
- Temas claro, escuro e automático; tamanho de fonte configurável.
- Markdown renderizado por criação segura de nós DOM.
- Content Security Policy e bloqueio de recursos externos não necessários.
- Chaves mantidas apenas na sessão por padrão.
- Exportação de backups sem credenciais por padrão.
- Anexos de imagens e arquivos textuais com limites explícitos.

## 0.7

- Interface anterior com um provedor configurado por conversa.
- Histórico em localStorage e dependências de bibliotecas externas via CDN.
