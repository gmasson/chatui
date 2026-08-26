# Ferramentas locais

Todas as ferramentas são executadas no navegador. Elas não enviam dados a servidores por conta própria.

| Ferramenta | Função | Disponível para modelos |
| --- | --- | --- |
| Calculadora | Expressões com parênteses e operadores aritméticos. | Sim |
| Data e hora | Data atual, ISO e timestamp Unix. | Sim |
| Converter timestamp | Conversão entre Unix, ISO e data local. | Sim |
| Gerar UUID | Identificador UUID v4. | Sim |
| Número aleatório | Inteiro com aleatoriedade criptográfica. | Sim |
| Gerar senha segura | Senha aleatória com letras, números e símbolos. | Não |
| Hash SHA-256 | Digest SHA-256 de texto. | Sim |
| Formatar JSON | Validação e formatação. | Sim |
| Codificar Base64 | Conversão de texto UTF-8 para Base64. | Sim |
| Decodificar Base64 | Conversão de Base64 para texto UTF-8. | Sim |
| Codificar URL | Codificação de componentes de URL. | Sim |
| Decodificar URL | Decodificação de componentes de URL. | Sim |
| Estatísticas de texto | Caracteres, palavras, linhas e estimativa de tokens. | Sim |
| Criar slug | Identificador amigável para URLs. | Sim |
| Ordenar linhas | Ordenação alfabética com suporte a português. | Não |
| Remover duplicatas | Eliminação de linhas repetidas. | Não |
| Extrair e-mails | Identificação de endereços de e-mail. | Sim |
| Extrair links | Identificação de links HTTP e HTTPS. | Sim |
| Converter cores | Conversão entre HEX, RGB e HSL. | Sim |
| Alterar capitalização | Maiúsculas, minúsculas, título e frase. | Não |
| Testar expressão regular | Correspondências com limites de segurança. | Não |
| Comparar textos | Diferenças linha por linha. | Não |
| Criar pasta | Diretórios virtuais aninhados por conversa. | Sim |
| Criar arquivo | Criação ou atualização de arquivos reais do workspace. | Sim |
| Ler arquivo | Consulta o conteúdo de um arquivo existente. | Sim |
| Atualizar arquivo | Substitui conteúdo completo ou um trecho específico. | Sim |
| Excluir arquivo | Envia arquivos e pastas para a lixeira recuperável. | Sim |
| Listar arquivos | Exibe caminhos, tipos e tamanhos do workspace. | Sim |
| Buscar arquivos | Procura conteúdo e nomes no workspace. | Sim |
| Preparar ZIP | Valida e prepara a entrega compactada do projeto. | Sim |

## Uso manual

1. Abra **Ferramentas**.
2. Escolha um utilitário.
3. Informe os parâmetros.
4. Clique em **Executar**.
5. Use **Inserir na conversa** se quiser adicionar o resultado ao campo de mensagem.

## Uso automático

Quando **Permitir que modelos usem ferramentas locais** estiver ativo e o provedor aceitar function calling, o modelo pode solicitar as ferramentas marcadas como disponíveis.

O ChatUI executa a função localmente e envia o resultado ao mesmo provedor para que ele produza a resposta final. Há um limite de 24 rodadas para permitir projetos com vários arquivos e evitar loops infinitos.

Senhas não são disponibilizadas automaticamente aos modelos. Use o gerador manualmente quando necessário.

Quando uma conversa ou agente possui skills com permissões explícitas, apenas as ferramentas autorizadas por essas skills são oferecidas ao modelo.
