# Segurança e privacidade

## Limites do modelo estático

O ChatUI envia requisições diretamente do navegador para o provedor selecionado. Não existe backend responsável por guardar ou intermediar credenciais.

Uma chave digitada na interface pode ser acessada por quem controla o mesmo perfil do navegador, por extensões maliciosas ou por código comprometido na origem. Não utilize credenciais compartilhadas em computadores públicos.

## Armazenamento de credenciais

- Padrão: `sessionStorage`, descartado conforme o ciclo de vida da sessão do navegador.
- Persistência opcional: `localStorage`, somente quando solicitada explicitamente.
- Fallback: memória da página quando o armazenamento web não estiver disponível.
- O estado principal e as conversas não carregam chaves.
- Backups excluem chaves por padrão.

Armazenamento persistente não significa criptografia em repouso. A proteção depende do sistema operacional, do perfil do navegador e dos controles de acesso do dispositivo.

## Proteções implementadas

- Markdown renderizado com `createElement` e `textContent`.
- Links limitados a `http`, `https` e `mailto`.
- `rel="noopener noreferrer nofollow"` em links externos.
- Content Security Policy sem scripts externos.
- Cabeçalhos de autenticação não podem ser definidos em configurações arbitrárias.
- URLs de provedores restritas a HTTP e HTTPS.
- Limites de tamanho, quantidade e formato para anexos.
- Calculadora sem `eval`, `Function` ou execução arbitrária.
- Expressões regulares com limite de tamanho e rejeição de padrões aninhados perigosos.
- Geração de UUID, números e senhas com Web Crypto quando disponível.
- Cache do service worker restrito a arquivos estáticos da própria origem.
- Workspaces isolados por conversa, com limites de quantidade e tamanho.
- Rejeição de caminhos absolutos, `..`, caracteres de controle e nomes inválidos.
- Exclusões enviadas para lixeira local, sem acesso ao disco do computador.
- Skills interpretadas como texto declarativo, sem execução do conteúdo importado.
- Ferramentas filtradas conforme as permissões das skills aplicáveis.
- Worker opcional limitado a rotas fixas, sem redirecionamento para destinos arbitrários.

## Conteúdo enviado aos provedores

O modelo escolhido recebe as mensagens incluídas na janela de contexto, as instruções aplicáveis, os anexos presentes nesse contexto e, quando habilitadas, as descrições das ferramentas locais.

Em execuções com agentes, cada agente recebe o contexto autorizado pela sua configuração. Modos com vários agentes fazem várias requisições, potencialmente para empresas diferentes.

Quando um modelo utiliza ferramentas de arquivos, nomes e conteúdos necessários para responder podem ser enviados ao provedor escolhido. Evite colocar credenciais ou dados sensíveis no workspace.

## CORS e contexto seguro

As políticas de CORS e mixed content pertencem ao navegador e ao provedor. O ChatUI não tenta contorná-las. Recursos como ditado, instalação PWA e determinadas APIs criptográficas podem depender de HTTPS, localhost ou permissões do navegador.

## Recomendação operacional

Use chaves com escopo reduzido, limites de gasto e revogação simples. Não compartilhe backups que incluam credenciais. Revogue imediatamente qualquer chave exposta.
