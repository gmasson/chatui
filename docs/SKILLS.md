# Skills, permissões e perfis

Skills são instruções reutilizáveis que especializam uma conversa ou um agente. Elas não executam código, não instalam programas e não concedem acesso externo.

## Criar uma skill

Abra **Skills → Criar skill** e configure:

1. Nome e descrição.
2. Palavras-chave informativas.
3. Instruções completas.
4. Ferramentas permitidas.
5. Estado ativo ou desativado.

Ao associar uma ou mais skills com permissões explícitas, somente a união das ferramentas autorizadas será oferecida ao modelo. Skills desativadas não são aplicadas.

## Associar a uma conversa

Abra **Opções da conversa → Instruções da conversa**. Escreva as instruções desejadas e marque as skills apropriadas. As configurações ficam restritas àquela conversa.

## Associar a um agente

Abra **Agentes**, edite um agente e marque as skills desejadas. O agente combina suas próprias skills com as skills da conversa, sem alterar outros agentes.

## Perfis reutilizáveis

Na tela de instruções, clique em **Salvar como perfil**. O perfil guarda as instruções e as skills selecionadas para aplicação em outras conversas.

## Importar SKILL.md

```md
---
name: "Revisão acessível"
description: "Revisa HTML e CSS para acessibilidade."
trigger: "acessibilidade, revisão"
tools: "read_file, update_file, list_files"
---

Revise elementos semânticos, textos alternativos, navegação por teclado,
contraste, rótulos e mensagens compreensíveis. Corrija arquivos existentes.
```

O importador interpreta apenas metadados simples e texto. Nada contido no arquivo é executado como JavaScript.
