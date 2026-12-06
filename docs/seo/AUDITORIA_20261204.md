# Auditoria SEO Fut7Pro, 04/12/2026

Continuação da investigação existente. Fontes: Search Console/LoomaScale, inspeção de URLs Google, HTTP público via Vercel, GitHub, Vercel, Render e Cloudflare. Não houve merge, deploy manual, mudança no Search Console ou alteração de dados de clientes. O Chrome não foi reutilizado após a interrupção de segurança.

## Cobertura e motivos

| Propriedade                 |                                     Indexadas |          Não indexadas |
| --------------------------- | --------------------------------------------: | ---------------------: |
| https://www.fut7pro.com.br/ |                                            22 |                     43 |
| https://app.fut7pro.com.br/ |                                           165 |                    604 |
| sc-domain:fut7pro.com.br    | Relatório agregado indisponível na integração | Não somar aos prefixos |

No site comercial (relatório de 29/11/2026): 26 detectadas sem indexação; 12 rastreadas sem indexação; duas alternativas canônicas; uma com redirecionamento; duas com canonical escolhido pelo Google diferente. As alternativas são variantes de tags com parâmetros. /pt redireciona para a raiz. Entre as rastreadas há um WOFF2, cuja exclusão como página é legítima. Os dois canonicals divergentes são /blog/tag/pagamento-de-pelada (Google escolheu /blog/tag/sistema-para-pelada) e /blog/tag/site-publico-do-racha (Google escolheu /blog/tag/app-para-racha). As tags têm sobreposição de conteúdo: não foi aplicado noindex indiscriminado para esconder esse diagnóstico.

No aplicativo: 38 não encontradas; 36 soft 404; 19 bloqueadas por robots; cinco noindex; quatro alternativas canônicas; dois redirecionamentos; 272 detectadas sem indexação; 228 rastreadas sem indexação. Os bloqueios de autenticação são esperados. A lista mistura conteúdo HTML, recursos estáticos, grupos reais e testes; não representa 604 defeitos de código.

## Causas e correções

P1: dois atletas inexistentes na API pública recebiam HTML 200: /vitrine/atletas/smoke-4/conquistas e /vitrine/atletas/kaique/historico. A verificação ocorria no cliente após o streaming. O middleware passa a verificar existência por um endpoint leve e isolado pelo tenant antes de enviar a resposta. Ausência confirmada gera 404 visual; indisponibilidade da API gera 503 com Retry-After, sem classificar o grupo como removido.

P1: páginas de histórico, conquistas e perfis inicialmente entregavam apenas “Carregando...”. As rotas afetadas agora recebem dados públicos no servidor. Componentes, filtros, revalidação e histórico de atletas arquivados são preservados. Os históricos detalhados ainda são conteúdos provisórios: continuam acessíveis com HTTP 200, mas recebem noindex e saem do sitemap. Conquistas sem uma política de conteúdo própria também não são promovidas para indexação. Atletas existentes não são transformados em 404.

P1: sitemap e metadata aplicavam regras diferentes. O backend usava a assinatura para listar grupos, enquanto a metadata os marcava indexáveis. O PR backend #212 centraliza visibilidade, finalidade estrutural, arquivamento e conteúdo. Não há critério financeiro nessa decisão. Grupos novos sem conteúdo continuam acessíveis com noindex até terem atletas e partidas com placares. A finalidade test/demo/development é um atributo estrutural opcional em AboutPage.data.seo, sem lista fixa de clientes. Os testes já existentes precisam ter sua finalidade confirmada e registrada administrativamente: não foi possível inferir de maneira confiável esse atributo histórico só pelo nome. Nenhum registro foi modificado. A lista do sitemap é paginada no banco.

P2: o site comercial anunciava 34 URLs em /sitemap.xml e 33 em /sitemap-estaticas.xml. /o-que-e-o-fut7pro respondeu 200, index/follow e canonical para si mesma. O PR site #133 unifica a fonte de URLs e preserva os aliases e filhos do índice. Robots permanece apontando /sitemap-index.xml. Datas artificiais são omitidas; artigos mantêm somente updatedAt/publishedAt válidos.

P2: o typecheck gerado após build encontrou handlers legados de arquivar/restaurar atleta com params síncronos. Foram adaptados ao Next.js 15 sem alterar autenticação, ID, proxy ou isolamento. Há quatro testes desse contrato.

## HTTP e CSS

As 51 URLs comerciais presentes nos sitemaps responderam 200 e tinham H1 único. Os dois CSS atuais responderam 200 com cache immutable. O CSS histórico e591de167c3c8c6b.css com dpl antigo respondeu 404 e não foi referenciado pelo HTML comercial atual. Isso é compatível com recurso de build removido, sem evidência nessa amostra de arquivo atual quebrado. Nenhuma regra foi adicionada para bloquear CSS/JS.

Cloudflare: www e app são DNS-only; api usa proxy para Render. Não há cache de HTML da Cloudflare nesses dois hosts que explique diretamente as exclusões. Vercel tem domínios verificados e redirecionamento permanente de sem-www para www; Render estava live no mesmo commit da main. Configurações preservadas.

## Desempenho e dados externos

02/11–01/12/2026 versus 03/10–01/11/2026, datas do Search Console:

| Propriedade | Cliques atual/anterior | Impressões atual/anterior | Posição atual/anterior |
| ----------- | ---------------------: | ------------------------: | ---------------------: |
| www         |                37 / 28 |             1.433 / 1.147 |              6,7 / 7,4 |
| app         |                  1 / 1 |                   36 / 68 |            11,4 / 12,2 |
| domínio     |                38 / 29 |             1.469 / 1.215 |              6,9 / 7,7 |

Os números de domínio incluem os prefixos. Site comercial: nenhum problema de segurança ou ação manual observado; relatório HTTPS com 14 URLs HTTPS e zero não HTTPS; Core Web Vitals com dados de campo insuficientes. Links: 504 internos e nenhum externo informado no relatório, sem inferir inexistência absoluta de backlinks. Quatro sitemaps comerciais e um do app sem erros ou avisos de envio. O sitemap do app registrava 345 URLs; o índice público atual anuncia vitrine e seu-racha. As datas e conceitos são diferentes.

Informações não expostas pela integração atual: cobertura agregada da propriedade de domínio; exemplos completos das demais exclusões; estatísticas detalhadas de rastreamento e recursos que falharam na renderização Googlebot; Core Web Vitals, HTTPS, ações manuais, segurança e links específicos do app/domínio após a interrupção. A inspeção de URLs não faz teste ao vivo nem devolve DOM renderizado. Para concluir também esses relatórios são necessários os exports correspondentes; não é necessário fornecer credenciais nem restabelecer o Chrome. Essas pendências não bloquearam as correções comprovadas. PageSpeed/Lighthouse externo não foi executado devido à rede local restrita.

## Validação e publicação

Antes da interrupção de execução local: três testes de sitemap comercial; 15 testes frontend de SEO/canonical; quatro testes de params/autenticação; 28 testes da área pública backend aprovados. Lint específico e typecheck executados. O build local comercial foi bloqueado ao buscar Google Fonts; o build web atingiu limite de memória local. Os workflows dos PRs executam as versões exatas do lockfile. O novo teste HTTP usa servidor de produção com backend simulado, sem clientes reais, para verificar resposta antes do streaming, HTML inicial, robots e canonical em navegador e Googlebot.

Publicação proposta após autorização: backend #212 antes deste frontend. Conferir /public/:slug/seo e /public/:slug/seo-resource antes de publicar o frontend. Site #133 pode ser publicado independentemente. Não houve alteração em assinatura, Guia, financeiro, Mercado Pago, DNS ou registros de clientes.

Após publicar: repetir as 36 requisições, conferir 404 de recursos inexistentes e 200 dos válidos, simular falha de API para confirmar 503, validar HTML sem scripts, metadata/canonical e CSS. Comparar XMLs e sua elegibilidade. Conferir autenticação, administração, Guia e assinatura. Só então considerar reenvio de sitemaps, validação ou indexação seletiva, mediante autorização. A indexação final e a atualização dos relatórios dependem do Google.

## Os 36 soft 404 consultados em produção

Prefixo: https://app.fut7pro.com.br. Quatro URLs do tenant temporário já respondiam 404; as outras 32 respondiam 200.

| Caminho                                                                      | HTTP | Observação                                                                    |
| ---------------------------------------------------------------------------- | ---: | ----------------------------------------------------------------------------- |
| `/quintasemlei/atletas/diego/historico`                                      |  200 | Atleta existe; histórico provisório com noindex                               |
| `/quintasemlei/atletas/balbuena/conquistas`                                  |  200 | Atleta existe com zero títulos; excluir do sitemap                            |
| `/quintasemlei/atletas/gabriel/conquistas`                                   |  200 | Atleta existe com zero títulos; excluir do sitemap                            |
| `/quintasemlei/atletas/balbuena/historico`                                   |  200 | Atleta existe; histórico provisório com noindex                               |
| `/quintasemlei/os-campeoes`                                                  |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/crossfut7/atletas/vanderson/historico`                                     |  200 | Atleta existe; histórico provisório com noindex                               |
| `/cearafut7/estatisticas/melhores-por-posicao/atacantes`                     |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/pelada-dos-amigos/estatisticas/ranking-geral`                              |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/smoke-emb-2606041926/estatisticas/artilheiros`                             |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/pelada-dos-amigos/estatisticas/artilheiros`                                |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/crossfut7/estatisticas/melhores-por-posicao/atacantes`                     |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/pelada-dos-amigos/estatisticas/melhores-por-posicao/zagueiros`             |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/atletas/anderson`                                            |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/real-evolution/atletas/luffy51628/historico`                               |  200 | Atleta existe; histórico provisório com noindex                               |
| `/real-evolution/estatisticas/ranking-quadrimestral`                         |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/vitrine/atletas/smoke-4/conquistas`                                        |  200 | API do atleta retorna 404, HTML 200; corrigido pelo preflight                 |
| `/real-evolution/os-campeoes`                                                |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/partidas/times-do-dia`                                       |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/estatisticas/ranking-geral`                                  |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/atletas/anderson/historico`                                  |  200 | Atleta existe; histórico provisório com noindex                               |
| `/futlegends-br/sobre-nos/prestacao-de-contas`                               |  200 | Página financeira; noindex                                                    |
| `/byd-sobral/estatisticas/melhores-por-posicao/zagueiros`                    |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/estatisticas/melhores-por-posicao/atacantes`                 |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/futlegends-br/atletas/oliveira/historico`                                  |  200 | Atleta existe; histórico provisório com noindex                               |
| `/futlegends-br/estatisticas/ranking-quadrimestral`                          |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/byd-sobral/estatisticas/ranking-anual`                                     |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/tenant-otp-1780341106354-8334/estatisticas/melhores-por-posicao/zagueiros` |  404 | 404 real já confirmado; novo rastreamento necessário                          |
| `/byd-sobral/os-campeoes`                                                    |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/tenant-otp-1780341106354-8334/estatisticas/melhores-por-posicao/meias`     |  404 | 404 real já confirmado; novo rastreamento necessário                          |
| `/seu-racha/atletas/neymar`                                                  |  200 | Página pública dinâmica; preservar existência e revisar conteúdo/HTML inicial |
| `/estatisticas/classificacao-dos-times?year=2026`                            |  200 | Alias legado sem tenant explícito; noindex                                    |
| `/estatisticas/classificacao-dos-times`                                      |  200 | Alias legado sem tenant explícito; noindex                                    |
| `/estatisticas/ranking-anual?year=2026`                                      |  200 | Alias legado sem tenant explícito; noindex                                    |
| `/tenant-otp-1780341106354-8334/estatisticas/melhores-por-posicao/goleiros`  |  404 | 404 real já confirmado; novo rastreamento necessário                          |
| `/tenant-otp-1780341106354-8334/estatisticas/melhores-por-posicao/atacantes` |  404 | 404 real já confirmado; novo rastreamento necessário                          |
| `/vitrine/atletas/kaique/historico`                                          |  200 | API do atleta retorna 404, HTML 200; corrigido pelo preflight                 |

## Relação das 43 URLs comerciais não indexadas

Prefixo: https://www.fut7pro.com.br/. Categoria observada no relatório original de 29/11/2026; a inspeção individual pode refletir outra atualização do Google.

| Caminho                                                      | Motivo original                           |
| ------------------------------------------------------------ | ----------------------------------------- |
| `/blog/apps-para-organizar-pelada`                           | Detectada sem indexação                   |
| `/blog/checklist-sorteio-times-futebol-7`                    | Detectada sem indexação                   |
| `/blog/controle-financeiro-para-racha`                       | Detectada sem indexação                   |
| `/blog/sorteio-inteligente-futebol7-times-equilibrados`      | Detectada sem indexação                   |
| `/contato`                                                   | Detectada sem indexação                   |
| `/embaixadores`                                              | Detectada sem indexação                   |
| `/encontrar-racha`                                           | Detectada sem indexação                   |
| `/para-atletas`                                              | Detectada sem indexação                   |
| `/recursos/comunicacao-e-engajamento`                        | Detectada sem indexação                   |
| `/recursos/conquistas-e-campeoes`                            | Detectada sem indexação                   |
| `/recursos/gestao-de-atletas`                                | Detectada sem indexação                   |
| `/recursos/grandes-torneios`                                 | Detectada sem indexação                   |
| `/recursos/integracoes`                                      | Detectada sem indexação                   |
| `/recursos/mensalistas`                                      | Detectada sem indexação                   |
| `/recursos/monetizacao-do-racha`                             | Detectada sem indexação                   |
| `/recursos/multi-admin`                                      | Detectada sem indexação                   |
| `/recursos/partidas-e-resultados`                            | Detectada sem indexação                   |
| `/recursos/patrocinios`                                      | Detectada sem indexação                   |
| `/recursos/perfil-do-atleta`                                 | Detectada sem indexação                   |
| `/recursos/placar-ao-vivo`                                   | Detectada sem indexação                   |
| `/recursos/prestacao-de-contas`                              | Detectada sem indexação                   |
| `/recursos/rankings-estatisticas`                            | Detectada sem indexação                   |
| `/recursos/relatorios`                                       | Detectada sem indexação                   |
| `/recursos/site-publico-do-racha`                            | Detectada sem indexação                   |
| `/recursos/sorteio-inteligente`                              | Detectada sem indexação                   |
| `/termos`                                                    | Detectada sem indexação                   |
| `/blog/pelada-racha-baba-varzea-nomes-do-futebol-amador`     | Rastreada sem indexação                   |
| `/_next/static/media/4c9affa5bc8f420e-s.p.woff2`             | Rastreada sem indexação                   |
| `/blog/tag/futebol-7`                                        | Rastreada sem indexação                   |
| `/blog/tag/sistema-para-pelada`                              | Rastreada sem indexação                   |
| `/blog/tag/futebol-entre-amigos`                             | Rastreada sem indexação                   |
| `/blog/tag/ideias-para-movimentar-o-racha`                   | Rastreada sem indexação                   |
| `/blog/mensalistas-no-racha`                                 | Rastreada sem indexação                   |
| `/blog/copa-do-mundo-no-racha`                               | Rastreada sem indexação                   |
| `/blog/app-para-organizar-pelada-e-racha`                    | Rastreada sem indexação                   |
| `/blog/tag/sortear-times`                                    | Rastreada sem indexação                   |
| `/blog/tag/app-para-racha`                                   | Rastreada sem indexação                   |
| `/blog/site-para-racha`                                      | Rastreada sem indexação                   |
| `/blog/tag/patrocinio-para-racha?tag=copa-do-mundo-no-racha` | Alternativa canônica                      |
| `/blog/tag/site-publico-do-racha?tag=comercio-local`         | Alternativa canônica                      |
| `/pt`                                                        | Redirecionamento                          |
| `/blog/tag/pagamento-de-pelada`                              | Canonical escolhido pelo Google diferente |
| `/blog/tag/site-publico-do-racha`                            | Canonical escolhido pelo Google diferente |

## Revisões e verificações adicionais

Os três CSS referenciados pelo HTML atual de vitrine e quintasemlei responderam 200 com cache immutable. A revisão identificou a fonte local de demonstração da vitrine: o seed e a verificação de existência preservam seus resolvedores existentes. Falhas isoladas do seed não derrubam a página; o cliente mantém sua interface de erro e nova consulta. A classificação dos times usa uma normalização de período compartilhada entre servidor e cliente, preservando a temporada como padrão e os aliases existentes.

## Classificação dos motivos e limites da evidência

- Exclusão legítima: login/admin, variantes com canonical correto, redirecionamentos intencionais, recursos estáticos tratados como páginas e recursos efetivamente removidos com HTTP 404.
- Problema técnico confirmado: HTML 200 para atletas ausentes; conteúdo público relevante entregue somente após JavaScript; divergência de listas e lastmod artificial; elegibilidade do sitemap baseada em assinatura e diferente da metadata.
- Possível problema que exige investigação: páginas públicas 200 com conteúdo insuficiente, classificação estrutural dos grupos antigos e qualquer recurso de build antigo ainda apontado por HTML em cache fora da amostra verificada.
- Situação dependente do Google: URLs válidas detectadas/rastreadas sem indexação, escolha de canonical entre arquivos de tags semelhantes, atualização das 36 ocorrências após novo rastreamento.
- Informação indisponível pela integração: os relatórios agregados e de interface enumerados acima. Não foram inferidos zeros nem somados dados sobrepostos.

O status 200 das páginas de grupos confirma a resposta pública, mas não comprova atividade, privacidade, finalidade de teste ou situação de remoção no banco. Os nomes não foram utilizados para inferir esses estados. A política nova usa atributos estruturais, existência e conteúdo; a classificação administrativa histórica desses grupos permanece pendente e nenhum dado pessoal foi consultado ou alterado.

O workflow SEO public rendering passou no commit 108fb715e6c0bc3c6fc17f44697d18e6253094aa: build de produção, typecheck após geração dos tipos e teste HTTP real antes do streaming. O ajuste seguinte aplica a formatação exigida pelo repositório e remove a etapa temporária de diagnóstico de formatação. Os resultados finais de todos os workflows devem ser conferidos no head do PR, sem reutilizar o resultado de um commit anterior.

## Estado dos grupos confirmado no Neon

Consulta somente de leitura na branch production, limitada a existência, arquivamento, atributos SEO, contagens de atletas não bots/não arquivados e partidas não excluídas com ambos os placares. Nenhum dado financeiro, email ou outro dado pessoal foi selecionado. Os resultados são uma fotografia da consulta de 04/12/2026:

- byd-sobral: existe, não arquivado, um atleta e zero partidas com placar.
- cearafut7: existe, não arquivado, um atleta e zero partidas com placar.
- crossfut7: existe, não arquivado, dois atletas e zero partidas com placar.
- futlegends-br: existe, não arquivado, dois atletas e zero partidas com placar.
- pelada-dos-amigos: existe, não arquivado, um atleta e zero partidas com placar.
- quintasemlei: existe, não arquivado, 11 atletas e zero partidas com placar.
- real-evolution: existe, não arquivado, um atleta e zero partidas com placar.
- smoke-emb-2606041926: existe, não arquivado, um atleta e zero partidas com placar.
- seu-racha: existe, não arquivado, 37 atletas e 61 partidas com placar.
- vitrine: existe, não arquivado, 37 atletas e 42 partidas com placar no backend. O frontend preserva a demonstração local que já utiliza.
- tenant-otp-1780341106354-8334: não existe no banco, coerente com as quatro respostas HTTP 404.

Nenhum desses registros contém purpose/indexable em AboutPage.data.seo ou os flags de visibilidade pública reconhecidos pela política. Isso não comprova que todos sejam grupos de produção; a finalidade histórica continua dependendo de classificação administrativa. Pela regra de conteúdo, os oito grupos existentes sem partidas não são promovidos à indexação, mas suas páginas continuam disponíveis. Seu Racha e Vitrine atendem ao limiar estrutural de conteúdo. A ausência no banco não diferencia exclusão anterior de slug nunca criado; em ambos os casos o recurso atual é inexistente.

## Conferência ampliada de metadata e acesso aos dados públicos

O crawl complementar de 51 URLs comerciais não encontrou títulos ou descrições duplicados nem JSON-LD com erro de sintaxe nas respostas obtidas. Uma requisição adicional ao artigo como-administrar-um-racha falhou na integração; a resposta 200 e H1 único já haviam sido confirmados na rodada anterior. Seis páginas de recursos não declaravam canonical: rankings-estatisticas, integracoes, multi-admin, patrocinios, prestacao-de-contas e relatorios. O PR site #133 acrescenta canonical próprio e um teste HTTP sobre o build com variantes de parâmetros.

P1: o robots do aplicativo bloqueava /api e, consequentemente, /api/public/, embora os hooks usem esses endpoints para renderizar dados públicos. A regra passa a permitir especificamente /api/public/, mantendo as demais APIs bloqueadas. O JSON público recebe X-Robots-Tag noindex/follow. Isso não libera endpoints privados nem altera autorização. O teste HTTP valida a precedência efetiva das regras, o status e o cabeçalho do JSON público.

A amostra da homepage, preços, artigo e artilheiros confirmou títulos próprios, H1 único e metadata/OG coerentes nas páginas existentes. O JSON-LD comercial contém Organization, WebSite, SoftwareApplication, WebPage, BlogPosting e BreadcrumbList conforme a página. A validação de sintaxe não equivale à aprovação de resultados avançados pelo Google. As imagens do artigo sem width/height explícitos usam aspect-ratio em CSS, logo não foram classificadas como causa comprovada de CLS. A tentativa de PageSpeed pela API pública também não foi acessível pela ferramenta externa; não foi inventada pontuação nem medição de LCP/INP/CLS.

O teste HTTP identificou duas fontes concorrentes de robots: public/robots.txt estático e src/app/robots.ts. O arquivo estático mantinha o bloqueio antigo de /api/ e impedia que a mudança na rota gerada tivesse efeito. O PR remove essa cópia estática; o endereço público /robots.txt permanece igual e passa a usar exclusivamente o gerador do Next.js. O bloqueio de toda a área /admin é preservado no gerador, além de /superadmin, APIs privadas e autenticação. O teste é executado sobre a resposta HTTP efetiva, não apenas sobre o arquivo TypeScript.

## Continuidade de 06/12/2026: regressão administrativa

A bateria administrativa terminou com três falhas na página pública de atletas e dois timeouts no rodapé do Guia. A fixture de backend exigia sessão antes de resolver os novos endpoints públicos de SEO; o middleware os consulta sem credenciais, conforme o contrato de produção. A fixture passa a responder tenant, política SEO e existência antes do bloqueio de sessão, restrita ao grupo de teste conhecido. Grupos e recursos ausentes continuam ausentes. Um teste Node separado verifica as respostas sem autenticação e confirma que admin/access, admin/hub e me ainda exigem sessão. A validação isolada passou com quatro testes. O CI completo deve confirmar os cenários de navegação e Guia; as verificações não foram removidas nem tiveram seus limites relaxados.

Na retomada, os três repositórios locais oficiais estavam limpos nas versões de produção já registradas. Não foi criado clone ou worktree para esta continuidade; as mudanças foram aplicadas à branch do PR existente. Nenhum merge, publicação manual, operação financeira ou alteração de dados de clientes foi realizado.
