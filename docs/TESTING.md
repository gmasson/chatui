# Validação do projeto

O ChatUI é uma aplicação estática sem etapa de build, pacotes ou servidores obrigatórios. A versão 0.9.0 foi validada em fluxos manuais completos; o resultado consolidado está em [TEST_REPORT.md](TEST_REPORT.md).

## Cobertura da validação

- Utilitários, Base64, JSON, hashes, identificação e validações.
- Renderização Markdown segura e bloqueio de links maliciosos.
- Segredos, cabeçalhos e normalização de configurações.
- Provedores OpenAI, Responses, Anthropic, Gemini e OpenCode Go.
- Protocolos por modelo, respostas completas e streaming SSE.
- Skills, instruções, importação Markdown e restrição de ferramentas.
- Pastas, arquivos, atualização, versões, busca e isolamento por conversa.
- Renomeação, lixeira, restauração, limites e proteção de caminhos.
- Estrutura e integridade de arquivos ZIP.
- Agentes individuais, execução sequencial, paralela, revisão e orquestrador.

A validação utilizou respostas simuladas e não envia credenciais reais. Saldo, conectividade, disponibilidade real de modelos e permissões CORS de serviços externos dependem da conta e do provedor utilizados.

## Funcionamento sem instalação

- Abrir `index.html` diretamente no navegador.
- Sem Node.js, npm, Composer, Python, PHP ou terminal.
- Dados, chaves e arquivos permanecem no navegador.
- Publicação em qualquer hospedagem estática (a instalação PWA requer HTTPS ou localhost).
