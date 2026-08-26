# Migração das versões anteriores

## Versão 0.8 para 0.9

O ChatUI 0.9 mantém as mesmas chaves de armazenamento da versão 0.8. Conversas, provedores, modelos, agentes e credenciais existentes continuam acessíveis quando a nova versão é aberta na mesma origem ou localização reconhecida pelo navegador.

Workspaces vazios, skills iniciais e perfis reutilizáveis são adicionados automaticamente. Faça um backup antes de substituir os arquivos se o histórico for importante.

## Versão 0.7

Na primeira abertura, o ChatUI também procura o armazenamento antigo identificado por `chatbot-data`.

## O que é migrado

- Conversas existentes.
- Títulos e mensagens.
- Prompts específicos de cada conversa.
- Provedores utilizados anteriormente.
- Modelos encontrados nessas conversas.
- Chaves de API associadas aos provedores antigos.

Provedores equivalentes são agrupados quando utilizam o mesmo tipo, endpoint e chave. Modelos encontrados em conversas diferentes ficam disponíveis na mesma conexão.

## Proteção das chaves

As chaves legadas são transferidas para o armazenamento de sessão, não para o novo estado principal. A persistência precisa ser habilitada manualmente para cada provedor.

Depois que o novo estado é salvo com sucesso, o armazenamento antigo é removido quando o navegador permite.

## Compatibilidade de nomenclatura

- O antigo provedor `claude` é migrado para `anthropic`.
- O antigo provedor `google` é migrado para `gemini`.
- Endpoints personalizados são preservados.

## Backups antigos

Backups com a estrutura antiga `{ "chats": [...] }` também podem ser importados em **Configurações → Dados → Importar backup**.

## Antes de atualizar

Caso o histórico seja importante, exporte um backup da versão anterior antes de substituir os arquivos do projeto.
