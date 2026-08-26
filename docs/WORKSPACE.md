# Arquivos, pastas e projetos ZIP

Cada conversa possui seu próprio workspace virtual, armazenado localmente no navegador. Arquivos de uma conversa não aparecem em outras.

## Operações

- Criar arquivos e pastas aninhadas.
- Importar arquivos textuais.
- Editar e salvar conteúdos.
- Renomear arquivos ou mover estruturas inteiras.
- Baixar arquivos individualmente.
- Restaurar versões anteriores.
- Enviar arquivos e pastas para uma lixeira recuperável.
- Exportar toda a estrutura em um ZIP compatível com UTF-8.

O ZIP é criado em JavaScript puro, sem bibliotecas, serviços externos ou programas instalados. O arquivo utiliza o método sem compressão para garantir compatibilidade em qualquer navegador com suporte a Blob.

## Limites

- Até 400 arquivos e pastas por conversa.
- Até 1 MB por arquivo textual.
- Até 12 MB em arquivos por workspace.
- Até 12 versões anteriores por arquivo.
- Até 200 entradas recuperáveis na lixeira.
- Até 14 níveis em um caminho relativo.

Conteúdo binário arbitrário não é suportado no editor textual. O armazenamento depende do espaço e das permissões do navegador.

## Criação pela IA

Modelos com suporte a ferramentas podem criar arquivos usando `write_file`. O ChatUI mostra os itens produzidos como cartões na resposta. Clique no cartão para visualizar o arquivo ou use **Baixar projeto ZIP** no painel lateral.

As ferramentas trabalham apenas no workspace da conversa atual. Caminhos absolutos, `..`, caracteres de controle e nomes inválidos são bloqueados.

O workspace não concede acesso automático ao sistema de arquivos do computador. Para obter arquivos reais, utilize os botões de download.
