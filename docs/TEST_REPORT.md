# Relatório de testes — ChatUI 0.9.0

Data de verificação: 24/08/2026.

| Bateria | Cenários aprovados | Objetivo |
| --- | ---: | --- |
| Testes executáveis no navegador | 79/79 | Ferramentas, provedores, segurança, skills, arquivos, ZIP e agentes. |
| Regressão da versão anterior | 32/32 | Migração, histórico, Markdown, credenciais, streaming e orquestração original. |
| Interface em desktop | 19/19 | Fluxo completo de configuração, conversa, arquivos, OpenCode, skills e orquestrador. |
| Interface em celular | 20/20 | Fluxo completo com navegação móvel e painel de arquivos. |
| Worker CORS opcional | 7/7 | Preflight, origens, rotas permitidas, credenciais e encaminhamento seguro. |
| Estrutura e integridade | 52/52 | HTML, CSS, CSP, scripts, manifesto, documentação, ausência de dependências e ZIP. |
| **Total** | **209/209** | **Todas as verificações concluídas.** |

## Pontos verificados

- Execução da aplicação e dos testes sem instalação ou servidor obrigatório.
- Ausência de arquivos e APIs específicas de Node.js, Composer, Python e gerenciadores de pacotes.
- Troca de provedores durante a mesma conversa.
- OpenCode Go com protocolos Chat Completions, Anthropic Messages e Responses.
- Respostas progressivas, chamadas de ferramentas e resumo oficial de raciocínio.
- Agentes com modelos próprios e execução planejada pelo orquestrador.
- Skills associadas a conversas e agentes, com filtragem de ferramentas.
- Arquivos reais no workspace, pastas, versões, lixeira e restauração.
- Geração automática de arquivos pela IA e cartões exibidos nas mensagens.
- ZIP válido, verificação CRC, nomes Unicode e conteúdo com emojis.
- Proteção contra caminhos inseguros, HTML malicioso e vazamento de credenciais.
- Layout adaptado a telas de desktop e estados de navegação em celular.

## Limitações da validação

Chamadas de API foram simuladas. A verificação não confirmou acesso a uma conta real, saldo disponível, modelos habilitados ou política CORS atual de provedores externos. Esses pontos dependem das credenciais e do serviço utilizado.
