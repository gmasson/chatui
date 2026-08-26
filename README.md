# ChatUI 0.9

Seu chat de inteligência artificial, seus provedores, seus agentes e seus arquivos. O ChatUI funciona diretamente no navegador: abra `index.html` e comece a configurar suas APIs.

**Não exige Node.js, npm, Composer, Python, PHP, servidor, instalação, build, frameworks, bibliotecas externas ou CDN.** Os testes também abrem diretamente no navegador.

## Começar

1. Extraia o projeto.
2. Abra `index.html` no navegador.
3. Acesse **Configurações → Provedores → Adicionar**.
4. Configure o endpoint, sua chave e os modelos disponíveis na sua conta.
5. Escolha o modelo no cabeçalho e inicie uma conversa.

A mesma pasta também pode ser publicada em qualquer hospedagem estática. APIs externas continuam exigindo internet, chave válida e permissão de CORS.

## Recursos principais

- Vários provedores e modelos configurados globalmente.
- Troca de inteligência artificial durante a mesma conversa.
- OpenCode Go, OpenRouter, OpenAI, Responses, Anthropic, Gemini, Groq, Mistral, Together, xAI, Ollama e endpoints compatíveis.
- Interface de mensageiro com conversas, prévias, balões, temas e adaptação para celular.
- Agentes configuráveis com modelo próprio, instruções, skills e permissões.
- Execução direta, individual, sequencial, paralela, por revisão ou com orquestrador.
- Skills reutilizáveis e importação de arquivos `SKILL.md`.
- Instruções e perfis próprios para cada conversa.
- Workspace separado por conversa, com pastas, arquivos, editor, versões e lixeira.
- Criação e atualização de arquivos pela IA, com cartões de acesso na conversa.
- Download individual e exportação de projetos em ZIP pelo navegador.
- 30 ferramentas locais, incluindo oito ações para arquivos e projetos.
- Streaming, cancelamento, anexos, busca, exportação e backups.
- Migração automática das versões anteriores.

## Provedores

| Provedor | Formato principal | Observação |
| --- | --- | --- |
| OpenCode Go | Automático, Chat Completions, Anthropic ou Responses | Permite escolher o protocolo por modelo. |
| OpenAI | Chat Completions ou Responses | Existem dois tipos de conexão disponíveis. |
| OpenRouter | Compatível com OpenAI | Aceita vários modelos na mesma conexão. |
| Anthropic | Messages API | Depende das permissões de acesso direto do provedor. |
| Gemini | `generateContent` | A chave segue no cabeçalho, nunca na URL. |
| Groq, Mistral, Together e xAI | Compatível com OpenAI | Cadastre apenas modelos disponíveis na sua conta. |
| Ollama e personalizado | Compatível com OpenAI | Podem aceitar endpoints locais sem chave. |

Disponibilidade de modelos, preços, limites, visão, streaming, ferramentas e raciocínio depende do provedor e da conta utilizada. O projeto não promete suporte a modelos não confirmados.

### Configurar OpenCode Go

1. Escolha **OpenCode Go** como tipo de provedor.
2. Utilize o endpoint `https://opencode.ai/zen/go/v1`.
3. Informe sua chave.
4. Cadastre seus modelos, um por linha.
5. Quando necessário, defina o protocolo explicitamente:

```text
meu-modelo-chat | openai
meu-modelo-anthropic | anthropic
meu-modelo-responses | responses
```

Se a API bloquear requisições diretas por CORS, existe um Worker **opcional** em `examples/cloudflare-cors-worker.js`. Copie seu conteúdo no editor do painel Cloudflare; nenhuma CLI ou instalação é necessária. Configure a URL publicada, terminada em `/v1`, como endpoint do provedor. O Worker não é necessário para provedores que já permitem chamadas do navegador.

## Arquivos e projetos

Use o botão de arquivos no cabeçalho para abrir o workspace da conversa atual.

- **Arquivo:** cria arquivos como `index.html` ou `assets/css/styles.css`.
- **Pasta:** cria diretórios virtuais, inclusive estruturas aninhadas.
- **Importar:** adiciona arquivos textuais existentes.
- **Editor:** permite alterar e baixar cada arquivo.
- **Versões:** restaura conteúdos anteriores depois de uma alteração.
- **Lixeira:** recupera arquivos e pastas excluídos.
- **Baixar projeto ZIP:** gera um arquivo ZIP válido diretamente no navegador.

Os arquivos são mantidos no armazenamento do navegador; eles não modificam automaticamente pastas reais do computador. Cada conversa comporta até 400 arquivos e pastas, com até 1 MB por arquivo e 12 MB por workspace.

Modelos com function calling podem usar `create_folder`, `write_file`, `read_file`, `update_file`, `delete_file`, `list_files`, `search_files` e `export_zip`, respeitando as skills e permissões ativadas.

## Skills e instruções

Abra **Skills** para criar, editar, importar ou exportar especializações. Cada skill possui nome, descrição, instruções e ferramentas autorizadas.

Para aplicar skills a uma conversa, abra **Opções da conversa → Instruções da conversa**. Nessa mesma tela, crie e reutilize perfis com instruções e combinações de skills.

Cada agente também pode receber suas próprias skills. Skills são instruções declarativas; elas não instalam programas nem executam código importado.

## Agentes e orquestrador

| Modo | Funcionamento | Chamadas mínimas |
| --- | --- | --- |
| Direto | O modelo ativo responde. | 1 |
| Um agente | Um especialista responde com seu modelo e suas instruções. | 1 |
| Sequencial | Os especialistas trabalham em ordem e o modelo ativo consolida. | Agentes + 1 |
| Paralelo | Os especialistas trabalham simultaneamente e o modelo ativo consolida. | Agentes + 1 |
| Revisão | Cada especialista revisa ou melhora o trabalho anterior. | Agentes + 1 |
| Orquestrador | O modelo planeja tarefas, distribui o trabalho e consolida a resposta. | Agentes + 2 |

Chamadas automáticas de ferramentas podem gerar requisições adicionais. Cada provedor pode cobrar individualmente. A execução depende da página permanecer aberta.

Os modos rápido, equilibrado e aprofundado alteram as instruções enviadas aos modelos. Quando a API disponibiliza um resumo oficial de raciocínio, ele pode ser exibido. O projeto não inventa nem revela raciocínios internos ocultos.

## Privacidade e segurança

- Conversas, arquivos, skills e configurações ficam neste navegador.
- Chaves ficam na sessão por padrão; a persistência exige ação explícita.
- Backups não incluem chaves, exceto quando você ativa essa opção.
- Markdown é renderizado com nós seguros, sem executar HTML inserido nas mensagens.
- Caminhos absolutos, travessia de diretórios e nomes inválidos são rejeitados.
- Exclusões de arquivos vão para a lixeira da conversa.
- Não existem scripts de terceiros, rastreadores, analytics ou CDNs.
- Service worker e instalação PWA são opcionais e dependem de HTTPS ou localhost.

Uma aplicação estática não consegue esconder sua chave de quem controla o mesmo navegador. Use credenciais pessoais e limites apropriados.

## Validação

A aplicação foi validada em fluxos completos de configuração, conversa, arquivos, OpenCode Go, skills, orquestração em desktop e celular, migração, segurança, Markdown e criação de ZIP. O histórico detalhado está em [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

São cobertos utilitários, segurança, Markdown, formatos de API, OpenCode Go, Responses, streaming, agentes, skills, arquivos, versões, lixeira, isolamento entre conversas e criação de ZIP.

## Comandos

`/help`, `/new`, `/clear`, `/tools`, `/agents`, `/skills`, `/files`, `/zip`, `/time`, `/calc expressão` e `/model identificador`.

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Provedores e OpenCode Go](docs/PROVIDERS.md)
- [Agentes e orquestração](docs/AGENTS.md)
- [Arquivos e ZIP](docs/WORKSPACE.md)
- [Skills e perfis](docs/SKILLS.md)
- [Ferramentas locais](docs/TOOLS.md)
- [Relatório completo de validação](docs/TEST_REPORT.md)
- [Migração](docs/MIGRATION.md)
- [Solução de problemas](docs/TROUBLESHOOTING.md)
- [Segurança](SECURITY.md)
- [Histórico de alterações](CHANGELOG.md)

## Licença

MIT. Consulte [LICENSE](LICENSE).
