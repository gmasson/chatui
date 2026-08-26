# Arquitetura do ChatUI 0.9

## Princípios

O projeto é uma aplicação estática HTML5, CSS3 e JavaScript puro. Não depende de bundler, transpiler, pacote NPM, servidor obrigatório, CDN ou biblioteca de interface.

Scripts clássicos com `defer` foram escolhidos para manter a abertura direta por `file://`. Os módulos compartilham apenas o namespace `window.ChatUI`.

## Módulos

| Arquivo | Responsabilidade |
| --- | --- |
| `config.js` | Versão, limites, templates de provedores e valores padrão. |
| `utils.js` | DOM seguro, identificadores, arquivos, formatação e validações. |
| `markdown.js` | Parser Markdown baseado em nós DOM, sem interpretação de HTML. |
| `storage.js` | IndexedDB, fallback localStorage, segredos, backups e migração. |
| `zip.js` | Estrutura ZIP, CRC-32 e codificação UTF-8 sem bibliotecas. |
| `workspace.js` | Pastas, arquivos, versões, lixeira, editor e exportação ZIP. |
| `tools.js` | Catálogo, execução e interface de 30 ferramentas locais. |
| `skills.js` | Skills, permissões, importação SKILL.md e perfis de conversa. |
| `providers.js` | Adaptadores HTTP, streaming SSE, autenticação e function calling. |
| `agents.js` | Agentes, execuções individuais e orquestração de especialistas. |
| `ui.js` | Renderização, diálogos, configurações, temas e seletores. |
| `app.js` | Inicialização, conversas, eventos, anexos e geração de respostas. |

## Estado principal

```json
{
  "version": "0.9.0",
  "conversations": [],
  "profiles": [],
  "agents": [],
  "skills": [],
  "promptTemplates": [],
  "settings": {},
  "activeConversationId": null
}
```

O estado contém perfis, modelos, agentes, skills, perfis e conversas. Cada conversa possui um workspace virtual independente. Chaves ficam separadas em armazenamento de sessão ou persistente.

## Conversas

Uma conversa não armazena um provedor obrigatório. Mensagens de assistente registram os metadados do modelo que realmente produziu a resposta.

A janela de contexto limita somente a quantidade de mensagens enviada em cada chamada. Nenhuma mensagem é descartada automaticamente do histórico.

## Fluxo de geração

1. O usuário escolhe um modelo e envia uma mensagem.
2. O controlador prepara a janela de contexto.
3. Skills, permissões e informações do workspace são adicionadas às instruções.
4. O orquestrador executa o modo escolhido e pode planejar tarefas previamente.
5. O adaptador traduz a solicitação para o formato do provedor.
6. Eventos SSE atualizam a resposta progressivamente, quando disponíveis.
7. Chamadas de ferramentas autorizadas são processadas no navegador.
8. Arquivos gerados são incorporados ao workspace e exibidos na conversa.
9. A resposta final e seus metadados são persistidos.

## Cache e offline

O service worker é registrado somente em HTTPS ou localhost. Seu cache é limitado a arquivos estáticos. Requisições de API, dados privados e respostas não são colocados nesse cache.

## Restrições reais

- APIs remotas dependem de internet e de permissões de CORS.
- Segredos não podem ser invisíveis ao navegador em uma arquitetura sem backend.
- Agentes não continuam trabalhando quando a página é fechada.
- Streaming, imagens, ferramentas e raciocínio nativo variam por provedor.
- O workspace não altera pastas reais sem um download solicitado pelo usuário.
- O Worker CORS representa infraestrutura serverless opcional; não é parte obrigatória da aplicação.
