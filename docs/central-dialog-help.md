# Ajuda contextual da Central e aviso de Permissions-Policy

Base analisada: frontend `10cd6cf0e58d5882a982aefff7e76529fcc1a6c9`.

## Cabeçalho confirmado em produção

Consulta de leitura em 03/12/2026, às 13h17 em Fortaleza (16h17 UTC):
`https://app.fut7pro.com.br/admin/assinatura/pagamentos`.
A resposta retornou HTTP 200, servidor Vercel e `x-matched-path` correspondente à página.

```text
Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

A origem é `WEB_SECURITY_HEADERS`, em `src/lib/security/csp.ts`, aplicado pelo
middleware do frontend. O valor efetivo coincide com a configuração. Não é necessário
alterar backend, Mercado Pago ou proxies para identificar esse emissor.

A documentação oficial do Chrome informa que a Topics API foi retirada:
https://privacysandbox.google.com/overview/status#topics.
O cabeçalho `browsing-topics=()` desabilita essa API nas versões que a implementam:
https://github.com/GoogleChrome/developer.chrome.com/blob/main/site/en/docs/privacy-sandbox/topics/index.md.

Mantivemos o cabeçalho completo, inclusive a diretiva, para preservar o bloqueio em
navegadores antigos. Não introduzimos seleção de política por User-Agent nem removemos
proteções de privacidade apenas para eliminar um aviso de compatibilidade. Nos navegadores
que não reconhecem a diretiva, ela é ignorada. Câmera, microfone, geolocalização, CSP,
proteção contra enquadramento e as demais políticas permanecem intactas.

A diretiva ainda está presente na resposta atual, apesar de o aviso ter deixado de aparecer
no teste relatado. Não há evidência para atribuir essa variação do console a uma falha de
pagamento ou a uma alteração temporária do servidor. Nenhuma mensagem do console foi silenciada.

## Modais revisados

| Contexto                              | Comportamento                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| Escolha/regularização de pagamento    | Ícone e opção inferior controlam um painel único; conteúdo conforme modalidades disponíveis. |
| Confirmação automática                | Explica somente a assinatura automática, sem misturar PIX com a autorização.                 |
| PIX                                   | Explica pagamento manual, periodicidade e prazo encerrado quando aplicável.                  |
| PIX inicial com autorização posterior | Explica a etapa inicial, sem afirmar que o fluxo é uma renovação manual recorrente.          |
| Cupom                                 | Explica validação e condições eventuais; não promete desconto ou dias extras.                |
| Criação/alteração de plano            | Explicação específica sobre a escolha e a conferência das condições.                         |
| Contato comercial                     | Esclarece que uma mensagem não confirma contratação nem pagamento.                           |
| Detalhes da cobrança                  | Explica situação, registros e diferença entre link e comprovante.                            |
| Cancelamento                          | Escudo vermelho preservado como alerta; não foi transformado em botão de informação.         |

O componente compartilhado só torna o ícone interativo quando recebe ajuda contextual.
Os demais usos existentes mantêm seu comportamento. A ajuda começa fechada, usa um único
estado e reinicia ao fechar, mudar de operação ou trocar de grupo. O acionamento inferior
rola apenas o conteúdo interno do modal até o painel. Não há modal sobreposto.

As animações e a rolagem respeitam `prefers-reduced-motion`. O botão possui área de toque
de pelo menos 44 px, nome acessível, foco visível, `aria-expanded` e `aria-controls`.
Escape, contenção de foco e devolução do foco ao controle de origem foram preservados.

## Limites e preservação financeira

Os conteúdos são derivados dos dados já disponíveis na tela. Dias gratuitos só são
explicados quando há um prazo de acesso gratuito vigente confirmado. Nenhum preço,
desconto, cupom ou data de cobrança foi fixado na ajuda.

As alterações não modificam os métodos de contratação, PIX, conciliação, consentimento,
operações duráveis, polling de capacidades, webhooks, permissões, cupons ou períodos.
Abrir e fechar a ajuda não inicia consultas ou operações financeiras. Os testes de interface
usam provedor simulado e interceptam os destinos externos. Não houve cobrança real,
alteração financeira em produção, merge ou deploy manual nesta tarefa.
