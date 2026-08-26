# Provedores e protocolos

## Adicionar uma conexão

Acesse **Configurações → Provedores → Adicionar**. Informe tipo, nome, endpoint, protocolo padrão, chave e modelos. Modelos ficam disponíveis em todas as conversas.

| Tipo | Endpoint de referência | Protocolo |
| --- | --- | --- |
| OpenAI Chat Completions | `https://api.openai.com/v1/chat/completions` | `openai` |
| OpenAI Responses | `https://api.openai.com/v1/responses` | `responses` |
| OpenCode Go | `https://opencode.ai/zen/go/v1` | Automático ou definido por modelo |
| OpenRouter | `https://openrouter.ai/api/v1/chat/completions` | `openai` |
| Anthropic | `https://api.anthropic.com/v1/messages` | `anthropic` |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/models` | `gemini` |
| Ollama | `http://127.0.0.1:11434/v1/chat/completions` | `openai` |

Cadastre somente modelos disponíveis na sua conta. Identificadores, limites e recursos são controlados pelo provedor.

## OpenCode Go

Configure a URL base oficial e informe sua chave. O ChatUI constrói a rota conforme o protocolo selecionado:

- `openai` → `/chat/completions`.
- `anthropic` → `/messages`.
- `responses` → `/responses`.

Para definir o protocolo de cada modelo, use uma linha por configuração:

```text
identificador-do-modelo | openai
outro-modelo | anthropic
terceiro-modelo | responses
```

Sem definição explícita, o modo automático usa o identificador como sugestão. Quando houver dúvida, informe o protocolo aceito pelo modelo na documentação oficial: <https://opencode.ai/docs/go/>.

## Worker CORS opcional

Alguns provedores podem recusar chamadas originadas diretamente do navegador. Para OpenCode Go:

1. Abra o painel web do Cloudflare Workers.
2. Crie um Worker pelo próprio painel.
3. Substitua o código pelo conteúdo de `examples/cloudflare-cors-worker.js`.
4. Publique.
5. Opcionalmente, configure `ALLOWED_ORIGIN` com a origem exata da interface.
6. No ChatUI, utilize `https://SEU-WORKER.workers.dev/v1` como endpoint.

Não é necessário instalar programas ou utilizar CLI. O exemplo encaminha somente quatro rotas fixas do OpenCode Go, rejeita destinos arbitrários e não grava sua chave.

O Worker é dispensável quando o provedor já disponibiliza CORS adequado. Ele representa uma camada serverless opcional; a interface continua estática.

## Segurança

Chaves ficam na sessão por padrão. Cabeçalhos de autenticação não podem ser configurados por campos adicionais. Gemini envia sua chave em cabeçalho, nunca na URL.

Streaming, ferramentas, imagens e resumos de raciocínio dependem do provedor. Provedores sem suporte a ferramentas podem receber uma nova tentativa automática sem function calling.
