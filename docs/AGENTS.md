# Agentes e orquestração

## Criar um agente

Acesse **Agentes → Criar agente** e configure:

- Nome.
- Função resumida.
- Instruções específicas.
- Modelo próprio ou uso do modelo ativo.
- Inclusão ou não do histórico da conversa.
- Permissão para ferramentas locais.
- Skills especializadas e ferramentas autorizadas por elas.

Os exemplos iniciais são Analista, Desenvolvedor, Redator e Revisor. Eles podem ser editados, excluídos ou restaurados.

## Selecionar uma execução

Use o seletor de orquestração abaixo do campo de mensagem. Ao escolher um modo diferente de **Direto**, selecione os agentes apresentados.

### Um agente

O especialista responde diretamente usando suas instruções. Caso possua um modelo próprio, esse modelo é utilizado no lugar do seletor geral.

### Sequencial

Cada agente trabalha em ordem e recebe as contribuições anteriores. Depois, o modelo ativo consolida o material em uma única resposta.

### Paralelo

Os agentes iniciam simultaneamente com a mesma solicitação. O modelo ativo reúne os resultados e resolve divergências.

### Revisão

O primeiro agente produz a primeira versão. Os agentes seguintes recebem o material anterior com instruções para analisar e corrigir. O modelo ativo entrega a resposta final.

### Orquestrador

O modelo ativo primeiro organiza as tarefas em um plano JSON. Depois, distribui as atividades para os agentes configurados, decide entre sequência ou paralelismo e consolida a entrega. O plano exibido contém tarefas e resultados, nunca raciocínios internos ocultos.

## Histórico e transparência

As contribuições dos especialistas e das ferramentas ficam registradas em uma área expansível da resposta. Essa área contém resultados produzidos pelos agentes, não raciocínios internos ocultos de modelos.

## Custos e limites

- Até oito agentes por execução.
- Um agente: no mínimo uma requisição.
- Vários agentes: no mínimo uma requisição por agente, mais uma de consolidação.
- Orquestrador: no mínimo uma requisição de planejamento, uma por agente e uma de consolidação.
- Function calling pode gerar requisições adicionais.
- Cada provedor aplica seus próprios custos, limites e políticas de dados.
- O navegador precisa permanecer aberto durante o processamento.

## Exemplo

Configure um Analista em um modelo econômico, um Desenvolvedor em um modelo especializado em código e um Revisor em outro provedor. Selecione **Sequencial** e marque os três agentes. O modelo escolhido no topo consolidará a resposta final após quatro chamadas mínimas.
