# Solução de problemas

## A página abre, mas a API não responde

Confira a conexão com a internet, o endpoint, o modelo e a chave. Se o navegador indicar erro de CORS, a origem da interface precisa ser autorizada pelo provedor.

## OpenCode Go não conecta ou informa CORS

Verifique primeiro a chave, o modelo, o endpoint `https://opencode.ai/zen/go/v1` e o protocolo configurado. Se a API bloquear a origem do navegador, publique o exemplo opcional `examples/cloudflare-cors-worker.js` pelo painel Cloudflare e configure a URL publicada, seguida de `/v1`, no provedor.

## OpenCode Go informa formato ou rota incorreta

Defina explicitamente o formato após o identificador: `modelo | openai`, `modelo | anthropic` ou `modelo | responses`. A escolha automática é apenas uma sugestão; consulte o formato aceito pelo modelo.

## HTTP 401

A chave está ausente, incorreta, expirada ou não pertence ao ambiente esperado. Atualize-a em **Configurações → Provedores**.

## HTTP 403

A conta ou chave não tem acesso ao modelo, ao endpoint ou ao recurso solicitado.

## HTTP 404

Confirme o endereço da API e o identificador exato do modelo cadastrado.

## HTTP 429

O provedor aplicou limite de requisições, uso ou saldo. Aguarde, ajuste a conta ou escolha outro modelo.

## HTTP 400 após ativar raciocínio nativo

O parâmetro opcional pode não ser aceito pelo modelo escolhido. Desative **Enviar parâmetro nativo de raciocínio quando compatível** e repita o teste.

## Ollama ou outro servidor local não conecta

Verifique se o serviço está realmente em execução, se o endpoint está correto e se a origem da interface foi autorizada nas configurações de CORS. Uma página HTTPS pode bloquear um endpoint HTTP local.

## O modelo não usa ferramentas

Confira se a opção está habilitada em **Configurações → Respostas** e se o modelo suporta function calling. Nem todo modelo ou provedor oferece esse recurso.

Quando a API informa explicitamente que ferramentas não são suportadas, o ChatUI repete a solicitação automaticamente sem function calling.

Também confirme se a skill associada permite a ferramenta necessária. Um modelo sem function calling não conseguirá criar arquivos automaticamente, mas você ainda pode criá-los pelo painel lateral.

## O arquivo não aparece na pasta do computador

O workspace fica no armazenamento do navegador. Use o botão de download do arquivo ou **Baixar projeto ZIP** para obter uma cópia no computador.

## O ZIP não é criado

Adicione pelo menos um arquivo ou pasta ao workspace. Confira também os limites de armazenamento, os caminhos e as permissões de download do navegador.

## A skill importada não funciona

Confirme se o arquivo contém nome e instruções, se a skill está ativa e se ela foi associada à conversa ou ao agente. Skills são instruções; elas não executam scripts.

## A imagem não é interpretada

A entrada por imagem depende de um modelo multimodal. Verifique também o limite de 2 MB e os formatos PNG, JPEG, WebP ou GIF.

## A chave desapareceu após fechar o navegador

Esse é o comportamento padrão. Para mantê-la no dispositivo, edite o provedor e habilite **Manter a chave após fechar o navegador**.

## A instalação como aplicativo não aparece

O modo PWA depende de HTTPS ou localhost e do suporte do navegador. A abertura direta por `file://` continua funcionando, mas normalmente não oferece instalação.

## O ditado por voz não aparece

O reconhecimento de voz depende da implementação, das permissões e do contexto de segurança do navegador. A ausência desse botão não impede o uso do chat.

## O navegador informa que não conseguiu salvar

O espaço disponível pode ter sido esgotado ou o armazenamento pode estar bloqueado. Exporte um backup imediatamente e reduza o volume de anexos ou mensagens.
