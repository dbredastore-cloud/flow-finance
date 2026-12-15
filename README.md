# flow-finance

Painéis internos em `gestorflowtools.shop` (GitHub Pages + Supabase).

| Página | O que é |
|---|---|
| `/financeiro/` | Receita, despesas e margem por ferramenta |
| `/afiliados/` | Vendas, faturamento e comissões dos afiliados da Kiwify + base de influencers |

## Afiliados

```
Kiwify API ──(a cada 5 min, pg_cron)──▶ Edge Function kiwify-sync ──▶ tabelas Supabase ──▶ /afiliados/
```

- `supabase/functions/kiwify-sync/` – busca `/affiliates` e `/sales` (com `view_full_sale_details`) e grava só as vendas que têm `affiliate_commission`. Na primeira vez importa 3 anos de histórico em partes (~110 s por execução); depois busca só o que mudou nos últimos 89 dias (aprovações, reembolsos, chargebacks).
- `supabase/migrations/` – tabelas `affiliates`, `affiliate_sales`, `kiwify_products`, `sync_state`, a view `affiliate_sales_v` e o agendamento.
- WhatsApp, Instagram, Facebook, YouTube, TikTok e notas são preenchidos à mão no painel; o sync nunca sobrescreve esses campos.
- O painel agrupa tudo por produto, com o nome cadastrado na Kiwify (todos os produtos da conta, não só as ferramentas Flow).

### Configuração (uma vez)

Supabase → Project Settings → Edge Functions → Secrets:

- `KIWIFY_CLIENT_ID`
- `KIWIFY_CLIENT_SECRET`
- `KIWIFY_ACCOUNT_ID`

(Kiwify → Apps → API.) Depois clique em **Sincronizar agora** no painel ou espere o próximo ciclo de 5 min.

### Deploy

- Páginas: push na `main` → GitHub Pages publica sozinho.
- Edge Function / banco: aplicados direto no projeto Supabase `jagmnogcpxeujtsrrotd`; os arquivos aqui são a fonte da verdade.

## YouTube

- Menu **YouTube** em `/afiliados/`: só entram influencers com o link do canal cadastrado na ficha.
- `supabase/functions/youtube-sync/` lê o canal (inscritos, views, nº de vídeos) e os últimos 100 envios, marcando quais são Shorts (confirmado pela URL /shorts/ID) pela YouTube Data API; roda a cada 6 h (`20260922_schedule_youtube_sync.sql`) ou pelo botão **Atualizar YouTube**.
- Secret necessário: `YOUTUBE_API_KEY` (Supabase → Edge Functions → Secrets).

## Canais favoritos (menu do /afiliados/)

- Acompanhar de perto youtubers que receberam acesso às ferramentas Flow. A estrela ☆ no **YouTube** (ao lado do nome do canal) e no **Rastrear Mercado** (tabela, painel lateral e tela expandida) favorita o canal; também dá para colar o link, @usuario ou ID no topo do menu.
- Cada canal tem a **data em que a Flow liberou o acesso**. A partir dela o card conta os vídeos publicados e quantos citam FlowPages, FlowTracking ou FlowSpy no título ou na descrição (por ferramenta), mostra se o canal já citava a Flow antes do acesso, o crescimento de inscritos, o último vídeo e um campo de observações. Filtros: divulgaram / ainda não divulgaram / sem data de acesso.
- **Abrir painel do canal** usa o dashboard do influencer (`assets/influencer-dash.js`, `openCtx`) com a janela começando na data de acesso: métricas dia a dia, views de cada vídeo, menções à Flow com o trecho, tabela de todos os vídeos e CSV.
- Coleta: `youtube-sync` lê os favoritos a cada 6 h (junto dos influencers) e, ao favoritar, busca 12 meses de vídeos (`fav_add` / `fav_sync`); cerca de 3 a 5 unidades da cota do YouTube por canal por rodada. Vídeos e fotos diárias ficam em `youtube_videos` e `youtube_channel_snapshots`.
- Banco: `yt_favorites`, visão `yt_favorites_summary` e função `flow_tool_hits` (migration `20261016_yt_favorites.sql`). Menu de acesso `af.favoritos` (tela Equipe); a estrela só aparece para quem tem esse menu.

## Tempo assistido do YouTube (YouTube Analytics)

- O influencer conecta o próprio canal no Portal do Afiliado (botão **Conectar YouTube**, login do Google só de leitura, Edge Function `yt-connect`). A `yt-analytics` lê a cada 6 h (cron `yt-analytics`): por dia do canal (views, horas assistidas, tempo médio por view, % do vídeo assistido, inscritos ganhos/perdidos), por vídeo desde a publicação e a curva de retenção dos vídeos dos últimos 180 dias e dos marcados com a Flow. O YouTube entrega só médias e totais (não o tempo de cada pessoa), com 2 a 3 dias de atraso.
- Aparece no dashboard do influencer (seção **Tempo assistido**: período 7/28/90 dias ou vigência com variação, gráfico diário, vídeos com a Flow × outros, vídeos que mais seguram o público, retenção; colunas Tempo médio e % assistido na tabela de vídeos e retenção ao abrir um vídeo), no menu **YouTube** (grupo "Tempo assistido · 28 dias" e colunas no detalhe do canal) e no Portal (Seu canal no YouTube).
- Tabelas `youtube_connections` (token, fechada), `youtube_analytics_daily`, `youtube_video_analytics`, `youtube_video_retention`, visão `youtube_connections_public`; `portal_youtube` passou a devolver `connection` e `yta`. Migration `20261118_youtube_analytics.sql`. Configuração do Google Cloud em `docs/youtube-analytics.md` (secrets `YT_OAUTH_CLIENT_ID`, `YT_OAUTH_CLIENT_SECRET`).

## Instagram dos influencers

- `supabase/functions/instagram-sync/` lê o Instagram dos afiliados com o perfil na ficha (`affiliates.instagram`) a cada 6 h (cron `instagram-sync`) ou pelo botão **↻ Instagram** no dashboard do influencer. Fase 1: Business Discovery (dados públicos de contas profissionais: seguidores, posts, reels, curtidas, comentários, visualizações, legendas). Fase 2: o influencer conecta o próprio Instagram no Portal do Afiliado (botão **Conectar Instagram**, Edge Function `ig-connect`) e a `ig-partners` lê de hora em hora stories, alcance, salvamentos e público (cron `ig-partners`, migration `20261027_ig_partner_connect.sql`); configuração e testadores em `docs/instagram-meta.md`.
- Tabelas `instagram_accounts`, `instagram_media`, `instagram_snapshots` e a função `portal_instagram` (migration `20261017_instagram.sql`). Aparece no dashboard do influencer (seção Instagram, com a contagem de reels/feed por mês ao lado das entregas do contrato) e no Portal do Afiliado (Seu Instagram).
- Configuração da Meta (secrets `IG_ACCESS_TOKEN` e `IG_BUSINESS_ID`): passo a passo em `docs/instagram-meta.md`.

## Influencers Flow (menu do /afiliados/)

- Influencers contratados: a estrela ☆ ao lado do nome (menu Afiliados ou ficha) cria o contrato em `influencer_contracts` (padrão: fixo, 30% de comissão, bônus de R$ 3.000 ao bater 150 vendas, 12 stories + 1 reels + 1 vídeo no YouTube por mês) e abre os termos para editar. Tirar a estrela só desativa; o histórico fica.
- Cada contrato mostra as vendas das ferramentas Flow (produtos com `tool_id`) dentro do período do contrato, o progresso até o bônus (e a data da venda que bateu a meta) e o fechamento mês a mês: vendas, faturamento, comissão paga (e o % pago, em amarelo se diferente do combinado), fixo, bônus, custo total e conteúdos.
- **Entregas de conteúdo** (por ciclo de 1 mês a partir da assinatura, dentro de `start_date`/`end_date`): o próprio influencer marca no Portal (aba **Conteúdo**) quais ferramentas Flow aparecem em cada vídeo do YouTube, post do Instagram e story (FlowPages, FlowTracking, FlowSpy; pode marcar mais de uma, tabela `content_tool_tags`). Só conta o conteúdo com pelo menos uma ferramenta marcada. Vídeos longos, reels e stories contam para a meta; Shorts, feed e carrossel marcados são **extras**, fora da meta, e aparecem nos relatórios. Um conteúdo com duas ferramentas conta 1 na meta e aparece nas duas. Tudo começa desmarcado.
- A visão `influencer_content_cycles` soma o marcado (`content_counts`) ao **ajuste manual** da equipe (`influencer_deliverables.stories_adj`, `reels_adj`, `youtube_adj`, campo +/− na tabela de ciclos). Os números lançados à mão antes disso viraram ajuste (marcados com ↺, coluna `legacy_adj`) e zeram sozinhos quando o influencer marca o primeiro conteúdo daquele tipo no ciclo (gatilho `content_tags_clear_legacy`, com anotação em `notes`); se a equipe editar o número, ele vira ajuste fixo e não zera mais. O cartão de cada influencer mostra também o ciclo atual por ferramenta e o que falta entregar.
- **Stories por print:** o influencer espera as 24 h, tira um print das métricas, informa o dia e anexa no Portal (bucket privado `story-prints`, uma pasta por afiliado). Cada envio aceita **até 3 prints** (a tela de métricas não cabe numa só; coluna `image_paths`), e dá para anexar ou tirar prints enquanto o story não foi confirmado (`portal_story_add_prints`, `portal_story_remove_print`; o story volta para a leitura). O story conta na meta assim que é enviado com uma ferramenta marcada. A tarefa agendada do Claude **"Leitura dos prints de stories"** (7h20 e 19h20, sem API paga) pede um passe de 15 min (`story_reader_ticket`), busca os prints pendentes com links assinados pela Edge Function `story-prints`, lê os prints de cada story juntos e grava em `ai_read` (`story_print_read`) as 10 métricas: visualizações, interações, atividade do perfil, curtidas, respostas, compartilhamentos e a navegação (avanço, saiu, voltar, próximo story). O influencer confere, corrige e confirma (`portal_story_confirm`, visualizações obrigatórias); nos relatórios os stories somam visualizações (`story_views`), só depois de confirmados. Ele também pode digitar os números e confirmar sem esperar a leitura. **Comparação:** cada story tem um **assunto** (o influencer escreve no envio ou depois; a leitura sugere pelo que aparece na miniatura, `ai_read.topic_guess`). `story_compare` traz os últimos 12 stories do influencer com números, as taxas sobre as visualizações (engajamento = interações ÷ visualizações; saídas = saiu ÷ visualizações) e a posição de cada um em cada métrica. No Portal, a aba Stories mostra os destaques (mais visualizações, mais engajamento, mais respostas, mais compartilhamentos, menos saídas, com o assunto), a tabela com ★ no melhor de cada coluna e a média, e em cada story em que ele ficou em 1º. A cada leitura, a tarefa escreve em `ai_insight` (`story_insight_set`) uma análise curta comparando o story com os últimos e sugerindo o assunto ou formato para repetir. Migration `20261103_story_compare.sql`. No painel, cada influencer tem **Stories do influencer**: dia, situação, ferramentas, o assunto, as 10 métricas (com * o que foi lido do print e ainda não foi confirmado, ★ no melhor de cada métrica entre os últimos 12), a análise e os prints.
- **Relatório:** `influencer_report(p_email)` devolve, por influencer ativo: vendas aprovadas na Kiwify por ferramenta dentro da vigência (combos ficam de fora), dias de contrato, média diária, projeção para 30 dias, entregas do ciclo atual, do mês do calendário e desde o início × o contratado, e o alcance dos stories confirmados. Base para o relatório mensal e o resumo diário.
- **Stories importados de relatório** (`source = 'import'`, migration `20261103_story_import.sql`): números já conferidos vindos dos insights do Instagram, com alcance, cliques no link (`link_taps`) e toques na figurinha @useaflow (`mention_taps`), o assunto e a análise de cada um. A miniatura vai para a pasta do afiliado no bucket `story-prints` pela ação `import_image` da Edge Function `story-prints` (mesmo passe da leitura). A comparação passa a mostrar alcance, cliques no link, CTR (cliques ÷ alcance) e toques @useaflow quando existem. Primeiro uso: os 11 stories do Tayron de 11/10 a 31/10 e os números do reel de 31/10 (alcance, interações, retenção).
- **Dashboard do influencer** (clicar no nome em Influencers Flow): a seção **Entregas no Portal** mostra o que ele fez na aba Conteúdo, do mais recente para o mais antigo: ferramentas Flow que marcou em cada vídeo, reels e post (com o título ou a legenda e o link), stories que enviou (quantos prints, assunto, situação, visualizações e a análise), com totais e a data da última ação. Na seção Instagram, cada post recente mostra a legenda inteira (quebras de linha mantidas, nomes das ferramentas destacados, botão **Ler legenda completa** nas longas) e as etiquetas **Marcado: …** (marcado pelo influencer) e **Cita a Flow na legenda**.
- **Clientes novos × já clientes** (dashboard do influencer, logo abaixo do Resultado do contrato; **só aparece para quem está em `owner_features` com a chave `inf.customer_origin`**, lista guardada só no banco): para cada venda paga das ferramentas Flow na vigência, confere se o mesmo e-mail já tinha uma compra paga **antes** em qualquer canal da empresa — Kiwify (qualquer produto, direto ou por afiliado), Hotmart (APPROVED/COMPLETE) ou TMB (Efetivado). Separa em **cliente novo**, **já cliente da ferramenta** (renovação/recompra) e **já cliente de outro produto** (cross-sell da base), com totais, divisão por ferramenta, filtro e a primeira compra de cada cliente (data, produto e plataforma). Função `influencer_customer_origin(contract_id)` (devolve `null` para quem não tem acesso), migration `20261118_influencer_customer_origin.sql`. Para liberar outra conta: `insert into owner_features (user_id, feature) select id, 'inf.customer_origin' from auth.users where email = '...'`.
- Migrations: `20260924_influencers_flow.sql`, `20261103_content_tags.sql`, `20261103_content_tags_legacy_adj.sql`, `20261103_story_multi_prints.sql`, `20261103_story_metrics.sql`.

## Receita automática no financeiro

- `supabase/functions/kiwify-revenue/` calcula, por produto e mês (horário de Brasília), a partir das vendas da Kiwify, e grava em `kiwify_monthly_product`; a função SQL `refresh_revenue_from_kiwify()` soma por ferramenta e preenche `monthly_revenue` (`source = 'kiwify'`). Roda a cada 30 min e sempre recalcula os últimos 3 meses (reembolsos mudam meses recentes).
- Regras: faturamento = valor líquido das vendas pagas; reembolsos = vendas do mês com status reembolsado; novos usuários = vendas pagas no mês; usuários totais = acumulado dos novos desde `tools.revenue_start`.
- Os valores lançados à mão antes da automação estão em `monthly_revenue_manual_backup`.
- Ferramentas sem produto da Kiwify ligado (ex.: Flow Subscriptions) continuam com receita manual.
- Avisos: o `kiwify-revenue` guarda cada venda em `kiwify_sales_snapshot` e relê meses fechados (os 3 últimos a cada 30 min, os demais 1x por dia). Se uma venda de um mês fechado muda de status/valor, grava em `revenue_alerts` (antes/depois + vendas afetadas) e o `/financeiro/` mostra o aviso no topo, com "marcar como visto".

## Segurança

- **Dados**: RLS em todas as tabelas exige `public.is_admin()` (usuário em `app_admins`). Visitante sem login (anon) não tem permissão em nenhuma tabela; conta logada fora de `app_admins` não enxerga nada. Para dar acesso a outra pessoa: `insert into app_admins (user_id, email) select id, email from auth.users where email = '...'`.
- **Login**: as páginas entram pela Edge Function `auth-login` (`assets/secure-login.js`), que grava cada tentativa em `login_attempts` (e-mail, IP, dispositivo — nunca a senha), bloqueia IP após 5 erros em 15 min (`login_gate`, atômico) e avisa no Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`). O painel financeiro mostra as tentativas falhas.
- **Sincronizadores**: só o cron (segredo no Vault) ou um administrador logado disparam `kiwify-sync`, `kiwify-revenue` e `youtube-sync`.
- **Indexação**: `robots.txt` + `noindex` em todas as páginas.
- A anon key nas páginas é pública por design; sozinha ela não lê nada.

## Flow Health (menu do /financeiro/)

- Função SQL `flow_health(ano)` calcula, venda a venda (`kiwify_sales_snapshot` + plano de cada venda em `kiwify_plans`): clientes ativos/em carência/cancelados, taxa de renovação (geral, mensal, anual), LTV histórico e projetado (ponderado por duração de plano), MRR/ARR, CAC (comissão de afiliados das 1ªs compras + despesas do grupo Marketing), payback, reembolso, coortes e planos.
- Metas anuais em `flow_goals` (2026: 8.600 novos clientes e R$ 3 milhões), editáveis no painel. "Novo cliente" = primeira compra paga na ferramenta; há opção de contar renovações como no financeiro.
- A duração de cada plano é deduzida do nome (Mensal=1, Trimestral=3, Semestral=6, resto=12) e pode ser corrigida na tabela "Planos".

## Cards Trello (menu do /financeiro/)

- Mostra os cards das listas **Testes do cliente** e **Em produção** dos boards do Trello das ferramentas Flow, com a **data de entrega** do card (atrasado / hoje / em N dias). Card sem data mostra quando entrou na lista.
- Para cada card, o Claude classifica o tipo de atualização (nova funcionalidade, melhoria, correção…) e escreve três textos, com botão **Copiar**:
  1. **Para mim** — o que é (contexto de antes e depois), como funciona, o que beneficia e para quem;
  2. **Slack da TB** — comunicado executivo, sem emojis: título, contexto, *O que muda*, *Impacto* e *Próximos passos*;
  3. **Instagram** — ganchos, roteiro de reels, sequência de stories, carrossel e outros formatos, com legendas e CTA.
- **Lido / Pendente**: cada card tem o botão **Marcar como lido** (`read_at`, gravado pela função `trello_set_read`, só admin). O filtro abre em **Pendentes**; o card lido vai para **Lidos** e pode voltar. O sync nunca mexe nisso.
- **Imagens**: os anexos de imagem do card ficam em `trello_cards.images` e abrem numa galeria. Como o Trello só entrega anexos com a chave da API, a imagem vem pela função (`action: "image"`).
- `supabase/functions/trello-cards/`: `sync` lê os boards (listas reconhecidas pelo nome, sem acento/maiúscula) e grava em `trello_cards`; `generate` gera os textos de um card; `image` devolve um anexo. Card que sai dessas listas some da tela (fica `active = false`). Se o card mudar no Trello, o painel avisa para refazer os textos. Migrations: `20261014_trello_cards.sql` e `20261015_trello_cards_read_images.sql`.
- O Trello é lido a cada 30 min (`20261014_trello_cards.sql`) ou pelo botão **Atualizar do Trello**.
- Textos, sem custo: a tarefa agendada **Textos dos Cards Trello** do app Claude (seg a sex, 8h, com o app aberto) lê os cards sem texto pelo conector do Supabase, escreve os textos e grava direto em `trello_cards.ai`. O painel mostra "Textos a caminho" até lá.
- Textos pela API (opcional, pago): com o secret `ANTHROPIC_API_KEY`, a função gera com `claude-opus-5-5` — 3 cards novos a cada 30 min, e o painel ganha os botões **Gerar textos**, **Refazer** e **Gerar textos pendentes**.
- Secrets (Supabase → Edge Functions → Secrets):
  - `TRELLO_KEY` e `TRELLO_TOKEN` (trello.com/power-ups/admin → Autenticação do Trello → chave de API → link "token");
  - `TRELLO_BOARD_IDS` (opcional, ids separados por vírgula; sem ele entram os boards abertos com "Flow" no nome);
  - `ANTHROPIC_API_KEY` (opcional, ver acima).

## Portal do Afiliado (/parceiro/)

- O afiliado (influencer) entra com login próprio e vê **só os dados dele**: vendas por período (aprovadas, pendentes, recusadas, reembolsos e chargebacks), cliente de cada venda com e-mail e WhatsApp (botão com mensagem pronta para recuperar a venda), comissão e %, vendas por dia, por produto, CSV, o contrato do Influencers Flow (termos, meta do bônus e fechamento mês a mês) e o canal do YouTube (com o painel completo do canal, só leitura).
- **Criar o acesso:** tela Equipe → *Portal do afiliado*. Vincula pelo e-mail de cadastro na Kiwify ou pelo CNPJ/CPF, gera a senha provisória e envia o e-mail com o link para o afiliado definir a senha. Na lista: ver o portal como ele vê, reenviar o acesso, redefinir senha, pausar/reativar, excluir e ligar/desligar os contatos dos clientes.
- **Segurança:** o afiliado não entra em `app_admins`, então todas as tabelas continuam fechadas para ele. Ele só lê pelas funções `portal_me`, `portal_sales`, `portal_contract` e `portal_youtube` (security definer), que descobrem o afiliado pelo login (`partner_users`) e ignoram qualquer e-mail vindo do navegador. A equipe com o menu Afiliados ou Influencers Flow pode abrir `/parceiro/?ver=<e-mail>` para ver como o afiliado vê. O líquido do produtor e as observações internas do contrato não saem para o portal. Login pela mesma função `auth-login` (bloqueio por força bruta, aviso no Telegram) e recuperação de senha pela `auth-mail`.
- **WhatsApp do cliente:** `affiliate_sales.customer_phone`, gravado pelo `kiwify-sync` a partir de `customer.mobile`. As vendas antigas são relidas uma vez, no tempo que sobra de cada sincronização (`sync_state.phone_backfill`). Também aparece na ficha do afiliado (menu Afiliados), com o e-mail do cliente.
- **Clientes agrupados:** a tabela de vendas mostra uma linha por cliente (pelo e-mail), com o resumo dos eventos; clicar abre todos os eventos dele (tentativas, pagamentos, reembolsos, chargebacks). **Recusadas sem compra** e **Pendentes sem pagamento** só trazem quem NÃO comprou depois a mesma ferramenta, por nenhum canal (com o afiliado, com outro afiliado ou direto: o banco confere em `affiliate_sales` e `kiwify_sales_snapshot` e devolve só a data, sem dizer de quem foi a compra). **Recuperados** = teve recusa ou pendência e comprou depois. Migration `20261017_portal_clients.sql`.
- **Acompanhamento de cada cliente:** o afiliado marca o cliente como **Feito** ou **Pendente** e anota o que foi tratado (filtro Todos / A tratar / Feitos; entra no CSV). Vale para o **histórico inteiro do cliente**, em qualquer período (tabela `partner_client_followups`, chave = e-mail do cliente). Grava só pela função `portal_set_client_followup`, que confere se o cliente comprou ou tentou comprar com aquele afiliado; a equipe vê em "Ver portal", só leitura. Migrations `20261016_partner_followups.sql` e `20261017_partner_client_followups.sql` (as anotações por venda foram migradas para o cliente).
- **Menu do portal:** *Resultados* (tudo acima), *Pautas Instagram* (as pautas que a equipe liberou, com a contagem das não lidas; ver Pautas Instagram abaixo) e *Conteúdo* (só com contrato de Influencer Flow).
- **Conteúdo:** progresso do ciclo (stories, reels e YouTube × meta, extras, alcance e a tabela por ferramenta) e três áreas para marcar as ferramentas: YouTube, Instagram (reels; feed e carrossel como extras) e Stories (envio do print e conferência dos números lidos). Sem o Instagram conectado aparece o aviso explicando o que deixa de entrar sozinho. Lê pela `portal_content` e grava por `portal_tag_content`, `portal_story_create`, `portal_story_confirm` e `portal_story_delete`, que descobrem o afiliado pelo login; na visão da equipe ("Ver portal") tudo fica travado. A bolinha do menu conta o que está sem marcar no ciclo atual e os stories para conferir. `assets/partner-content.js`, migration `20261103_content_tags.sql`.
- **Sua análise (topo de Resultados):** para cada influencer contratado, os números de agora (`influencer_analysis_facts`: vendas e comissão do mês × mês anterior, meta do bônus com ritmo necessário e projeção, entregas do mês com o ritmo esperado, YouTube e Instagram dos últimos 30 dias × 30 anteriores, destaques e conteúdo sobre a Flow) e o texto escrito pelo Claude falando com ele, com "O que fazer agora". O texto é gravado em `partner_analyses` pela tarefa agendada **"Análise e Avisos FlowFinance"** (7h40); o portal lê pela `portal_analysis`, que descobre o afiliado pelo login (cada um só vê a própria). Crescimento de inscritos e seguidores aparece quando houver 30 dias de histórico nas fotos diárias. Migration `20261028_influencer_analysis.sql` (`assets/partner-analysis.js`, visual de `fin-analysis.css`).
- Migration: `20261016_partner_portal.sql`.

## Acesso por menu (tela Equipe)

- Cada pessoa em `app_admins` tem um perfil: **Admin** (`role = 'admin'`, vê todos os menus e gerencia a Equipe) ou **Acesso personalizado** (`role = 'custom'`, vê só os menus em `menus`). Quem já tinha acesso antes desta mudança ficou como Admin.
- Menus: Financeiro → `fin.financeiro` (Home e ferramentas), `fin.health`, `fin.clients`, `fin.hours`, `fin.trello`, `fin.instagram`, `fin.ideias`, `fin.avisos`; Afiliados → `af.overview`, `af.base`, `af.flowinf`, `af.products`, `af.youtube`, `af.mercado`. A lista fica em `assets/flow-access.js`, na Edge Function `team-admin` e na migration `20261015_menu_access.sql`; menu novo precisa entrar nos três.
- Proteção nos dados, não só na tela: as policies de cada tabela usam `public.can(array[...menus])`, então quem só tem Cards Trello não lê despesas nem pela API. `is_owner()` = perfil admin (tentativas de login, tela Equipe); `my_access()` devolve o perfil de quem está logado.
- No painel, os itens do menu têm `data-menu`, os links entre painéis `data-page` e o link da Equipe `data-admin-only`; quem não tem nenhum menu de um painel é levado ao primeiro que pode ver.
- Gerenciar: tela Equipe → **Editar acesso** (ou o seletor ao adicionar pessoa). Precisa sobrar sempre pelo menos um Admin.

## Pautas Instagram (menu do /financeiro/)

- Painel de pautas a partir das entregas do Trello, só com o que **não é bug** (coluna gerada `trello_cards.is_bug`: etiqueta "Bug", tipo "Correção de bug" ou nome começando com "[Bug]").
- Para cada card: o que foi feito, ângulo, formato ideal, ganchos, roteiro de Reels cena a cena (tempo, imagem, fala, texto na tela), carrossel slide a slide, sequência de stories, legenda, hashtags e dica de gravação (coluna `ig`), além dos textos Para mim e Slack dos Cards Trello. Tudo com botão Copiar.
- Marcações compartilhadas pela equipe, que ligam e desligam: **Lido**, **Interessante** e **Conteúdo feito** (marcar Conteúdo feito também marca Lido). Gravadas pela função `trello_ig_flag`, com quem marcou e quando. Filtros por situação, ferramenta, tipo e formato ideal.
- O conteúdo é escrito pelo Claude (sem API paga): a tarefa agendada "Textos dos Cards Trello" escreve `ai` e depois `ig` dos cards novos. Enquanto `ig` não existe, o painel mostra as ideias básicas de `ai.instagram`.
- Acesso: menu `fin.instagram` na tela Equipe. Migration `20261015_trello_instagram.sql`.
- **Pautas para os influencers:** cada card tem o botão **⇪ Mostrar aos influencers** (filtro *Para influencers*). Os cards liberados aparecem no menu **Pautas Instagram** do Portal do Afiliado, com o card completo menos o link do Trello, o nome interno do card e a aba "Para mim e Slack" (esses textos internos nem saem do banco para o portal). Lá, Lido, Interessante e Conteúdo feito são de cada afiliado (tabela `partner_ig_flags`): o que um marca não aparece para os outros nem mexe nas marcações da equipe. A equipe liga/desliga pela função `trello_ig_share` (`trello_cards.ig_partner_at/by`); o portal lê pela `portal_ig_cards` e marca pela `portal_ig_flag`, que descobrem o afiliado pelo login. Em "Ver portal" a equipe vê as pautas, mas as marcações ficam travadas. Migration `20261028_ig_partner_pautas.sql`.

## @useaflow (menu do /financeiro/)

- Tudo da conta da Flow num menu só (`assets/useaflow.js`), em abas: **Desempenho**, **Stories**, **Comentários** e **Direct** (`assets/instagram-perf.js`, menu `fin.instagram`) e **Ideias dos usuários** (`assets/user-ideas.js`, menu `fin.ideias`). O item aparece para quem tem qualquer um dos dois menus (`data-menu-any` em `assets/flow-access.js`), e cada aba só para quem tem o menu dela. A antiga tela "Ideias Usuários" abre direto na aba Ideias.
- **Desempenho:** seguidores, alcance, visualizações, interações e respostas a stories dos últimos 7 dias (com a variação sobre os 7 anteriores), alcance por dia em 30 dias e todos os posts e reels com alcance, views, curtidas, comentários, compartilhamentos, salvos, engajamento, seguidores ganhos, visitas ao perfil, tempo médio assistido e pulos nos 3 primeiros segundos (ordenável).
- **Stories:** o histórico de `ig_stories` (ver abaixo). **Comentários:** todos os comentários e respostas, com busca. Sem a permissão `instagram_manage_comments` no token, a Meta não manda o @ de quem comentou.
- **Direct:** conversas e mensagens (`ig_conversations`, `ig_messages`), com filtros Sem resposta, Respostas a stories e Menções em stories (quando outra conta marca o @useaflow num story, a menção chega como mensagem). `supabase/functions/instagram-dm/` lê de hora em hora (cron `instagram-dm`, minuto 47) pela Página ligada ao Instagram; precisa do token com `instagram_manage_messages` e `pages_manage_metadata`, da Página atribuída ao usuário do sistema e ligada ao @useaflow, e de "Permitir acesso a mensagens" ligado no app do Instagram. A Meta só entrega as mensagens mais recentes de cada conversa; o painel guarda o que já leu. Mensagens não vão para o cache da aba. Migration `20261024_ig_direct.sql`; última rodada em `sync_state.instagram_dm_last_run`.
- `supabase/functions/instagram-own/` lê pela Graph API, a cada 6 h (cron `instagram-own`, minuto 27), os posts e reels com as métricas (`ig_media`), os comentários (`ig_comments`) e o resumo diário da conta (`ig_account_daily`: 30 dias na primeira vez, depois os últimos 3). O botão **Atualizar agora** de cada aba chama a função na hora. Última rodada em `sync_state.instagram_own_last_run`. Migration `20261024_ig_own.sql`; leitura pelo menu `fin.instagram`.

## Radar Instagram (menu do /financeiro/)

- Acompanha perfis de concorrentes, influencers e qualquer @ do mercado. Cole o @ ou o link; o perfil entra com uma categoria (Concorrente, Influencer, Mercado) e uma observação opcional, e é lido na hora (até 200 posts). Depois, todos são relidos a cada 6 h (cron `ig-radar`, minuto 37; 50 posts por perfil).
- Cada card mostra seguidores e crescimento em 7 dias, posts por semana (últimos 30 dias), engajamento ((curtidas + comentários) ÷ seguidores, últimos 12 posts), média de views, formato mais usado e o último post. Ao abrir: bio, site, gráfico de seguidores por dia, todos os posts e busca na legenda (para achar menções a ferramentas). Ordena por seguidores, crescimento, engajamento, views ou frequência.
- A Meta (Business Discovery) só mostra contas profissionais (Empresa ou Criador): conta pessoal ou @ errado fica com o aviso e a mensagem da Meta. Alcance, stories e público de outros perfis não saem por API. O crescimento conta a partir do dia em que o perfil entrou no radar.
- `supabase/functions/ig-radar/`, tabelas `ig_radar_profiles`, `ig_radar_media`, `ig_radar_snapshots` (migration `20261024_ig_radar.sql`), tela `assets/ig-radar.js`. Acesso pelo mesmo menu do Instagram (`fin.instagram`): quem vê pode adicionar, editar e tirar perfis. Última rodada em `sync_state.ig_radar_last_run`.

## Stories do @useaflow

- A Meta só entrega um story (e as métricas) nas 24 h em que ele está no ar. `supabase/functions/instagram-stories/` roda de hora em hora (cron `instagram-stories`, minuto 17), lê os stories no ar pela Graph API e grava cada um em `ig_stories` com alcance, visualizações, respostas, compartilhamentos, interações, seguidores ganhos, visitas e atividade no perfil e a navegação (avançou, voltou, saiu, pulou para a próxima conta). Cada leitura também vai para `ig_story_snapshots`; quando o story sai do ar, a última leitura fica como final (`final = true`).
- Story com menos de 5 contas não tem métricas na Meta (fica a nota em `insights_note`). Votos de enquete, perguntas da caixinha e texto das respostas não saem por API.
- Mesmos secrets do `instagram-sync` (`IG_ACCESS_TOKEN`, `IG_BUSINESS_ID`); passo a passo em `docs/instagram-meta.md`. Última rodada em `sync_state.instagram_stories_last_run`. Leitura: menu `fin.instagram`. Migration `20261024_ig_stories.sql`.

## Ideias dos usuários (aba do menu @useaflow)

- O que o público pede, sugere ou pergunta sobre FlowSpy, FlowPages e FlowTracking, para decidir o que entra nas ferramentas. Tabela `user_ideas` (migration `20261024_user_ideas.sql`), tela `assets/user-ideas.js`.
- Cada pedido tem origem (comentário, caixinha, Direct, enquete, outro), ferramenta, tipo (ideia, dúvida, compra, problema), status (Novo → Em análise → No roadmap → Entregue, ou Descartado) e observação da equipe. O status muda direto no card; quem registrou e quem alterou por último é gravado pelo banco (`created_by` / `updated_by`, e-mail do login).
- **Comentários e Direct** do @useaflow entram sozinhos: a tarefa agendada do app Claude "Ideias dos usuários: comentários e Direct do @useaflow" (todo dia, 9h, com o app aberto) lê `ig_comments` e `ig_messages` no Supabase, classifica (ideia, dúvida, compra, problema; elogios ficam de fora) e grava com `ig_comment_id` / `ig_message_id` únicos, então pode rodar de novo sem duplicar.
- **Caixinha de perguntas e enquetes** não saem pela API do Instagram: a equipe registra pelo botão **+ Registrar pedido**.
- Acesso: menu `fin.ideias` na tela Equipe (leitura e escrita pelo mesmo menu).

## Avisos (menu do /financeiro/)

- O que está acontecendo no negócio, numa tela só (`assets/alerts.js`). As regras rodam no banco, sem IA e sem custo: `public.generate_alerts()` (migration `20261027_alerts.sql`) roda a cada 30 min (cron `alerts-generate`, minutos 3 e 33) e grava em `alerts`, um aviso por chave estável:
  - **Faturamento:** cada ferramenta e o total, mês atual até agora contra o mês passado até o mesmo ponto (vendas pagas, valor líquido, de `kiwify_sales_snapshot`). Queda de 10% vira Atenção, de 25% vira Crítico e alta de 10% vira Bom.
  - **Reembolsos:** reembolsos e chargebacks do mês contra o mesmo período do mês passado, pico de reembolsos nas últimas 24 h (com o dia das vendas reembolsadas) e meses fechados que mudaram na Kiwify (`revenue_alerts` ainda não vistos).
  - **Afiliados** (só produtos das ferramentas): quem subiu ou caiu forte contra o mês passado, quem parou de vender (0 vendas em 7 dias depois de vender nas 2 semanas anteriores) e o top 5 do mês.
  - **Influencers:** entregas do contrato no mês atual (stories pelo ritmo do mês; reel e YouTube na última semana) e pendências do mês fechado. A contagem é o conteúdo que o influencer marcou no Portal com pelo menos uma ferramenta Flow (stories, reels e vídeos longos) mais o ajuste manual de Influencers Flow. Contratos que terminam em até 15 dias aparecem com o progresso até o bônus.
  - **Instagram (@useaflow):** views da semana contra a anterior, seguidores ganhos ou perdidos e post com o dobro da mediana de views.
  - **Sistema:** sincronização da Kiwify ou do Instagram parada.
- Aviso que deixa de valer some sozinho (`resolved_at`). Aviso que muda de gravidade volta como não visto. "Marcar como visto" vale para todos (`alert_set_seen`). Botão **Recalcular agora** roda as regras na hora.
- **Resumo da IA:** a Edge Function `supabase/functions/alerts-digest/` roda as regras, manda os avisos abertos para o Claude Haiku (`claude-haiku-5-5`, esforço baixo) e grava o texto em `alert_digests`. A IA só escreve sobre os números que as regras já calcularam. Roda todo dia às 8h de Brasília (cron `alerts-digest`, 11h UTC, com `x-cron-secret`) e manda no Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, os mesmos do aviso de login). O botão **Gerar resumo da IA** da tela gera na hora, sem Telegram. Custo: uma chamada por dia com poucos milhares de tokens, frações de centavo (bem menos de US$ 1 por mês).
- **Sem API paga (como está hoje):** a tarefa agendada do Claude **"Análise e Avisos FlowFinance"** (app do Claude no computador, todo dia às 7h40) roda as regras, escreve o resumo dos avisos e grava em `alert_digests` com `source = 'claude'`. Às 8h, a `alerts-digest` manda esse texto no Telegram (se foi escrito nas últimas 6 h); se a tarefa não rodou (computador desligado), vai o resumo montado pelas regras. A tela Avisos mostra o texto do Claude das últimas 30 h mesmo que alguém clique em **Atualizar resumo** depois. O secret `ANTHROPIC_API_KEY` é opcional: se um dia for cadastrado, a função passa a escrever sozinha pela API.
- Acesso: menu `fin.avisos` na tela Equipe (`alerts` e `alert_digests` só abrem para esse menu; admin vê tudo).
- **Ver reembolsos e chargebacks:** os avisos de reembolsos do mês, pico de 24 h e chargebacks têm o botão que abre a lista dos casos (`assets/alert-refunds.js`; também no botão **Reembolsos e chargebacks** do topo). Filtros por período (24 h, 7 dias, este mês, mês passado, 30 e 90 dias), tipo e ferramenta, busca, CSV; números do período, tempo até o reembolso, concentração por dia da venda, por ferramenta e por afiliado. Dados pela função `alert_refunds(de, até)` (migration `20261028_alert_refunds.sql`), pela data do reembolso/contestação, a mesma regra dos avisos; abre para `fin.avisos` e `fin.financeiro`.

## Análise da IA (topo da Home do /financeiro/)

- Painel **Análise da IA** no topo da Home (`assets/fin-analysis.js`). O banco calcula todos os números em `public.fin_analysis_facts()` (migration `20261028_fin_analysis.sql`) e a IA só interpreta:
  - mês atual até agora × mês anterior até o mesmo dia × mesmo mês do ano passado até o mesmo dia;
  - mês anterior fechado × o mesmo mês no ano passado, com despesas e resultado (líquido − despesas);
  - ano atual até hoje × ano passado até a mesma data, com as despesas dos meses fechados;
  - por ferramenta e no total: vendas pagas, líquido, ticket médio, vendas de afiliados, reembolsos e chargebacks (pela data em que aconteceram), valor reembolsado e taxa de reembolso; série mês a mês desde o início do ano passado; projeção do mês no ritmo atual.
- Vendas vêm de `kiwify_sales_snapshot` (status atual: venda reembolsada depois conta como reembolso) e despesas de `monthly_expenses` (só meses fechados).
- A Edge Function `supabase/functions/fin-analysis/` manda esses números para o Claude Haiku (`claude-haiku-5-5`, esforço médio), que escreve em seções: resumo, mês × mês anterior, mês × ano passado, mês fechado × ano passado, ano × ano, reembolsos e chargebacks, afiliados, projeção e o que fazer agora. Guarda texto e números em `fin_analyses`. Roda todo dia às 8h10 de Brasília (cron `fin-analysis`, 11h10 UTC, com `x-cron-secret`) e pelo botão **Gerar análise agora**. Custo: uma chamada por dia, centavos por mês.
- Leitura em camadas na Home: manchete "Em 10 segundos" (seção RESUMO), 4 cartões de comparação (líquido em destaque, variação, vendas, ticket, reembolso em p.p. e resultado com despesas), barra de projeção do mês com as marcas do mês anterior e do mesmo mês do ano passado, gráfico dos últimos meses (líquido × despesas, mês atual projetado), barras por ferramenta e "O que fazer agora" em cartões numerados. As demais seções abrem em **Ler análise detalhada**, com valores e percentuais destacados. Cartões e gráficos usam só os números (`facts`) e aparecem mesmo sem texto. **Sem API paga:** o texto é escrito pela mesma tarefa agendada do Claude (**"Análise e Avisos FlowFinance"**, 7h40), que grava em `fin_analyses` com `source = 'claude'`; a Home mostra esse texto por 36 h, mesmo depois de **Atualizar números**. Sem texto recente, aparece só a tabela de comparativos com as variações.
- Acesso: menu `fin.financeiro` (`fin_analyses` só abre para esse menu).

## Insights da IA em cada menu (Financeiro e Afiliados)

- Bloco **Insights da IA** entre o título e a tela de cada menu (`assets/ai-insights.js` e `.css`): uma manchete, 2 a 4 pontos com números e comparações e uma **AÇÃO** sugerida. Troca de conteúdo junto com o menu, some quando não há texto, e "Recolher/Abrir" fica guardado no navegador.
- Textos em `menu_insights` (migration `20261028_menu_insights.sql`): `key` = tela (`tool:<slug>` para a página de cada ferramenta, `fin.health`, `fin.clients`, `fin.hours`, `fin.trello`, `fin.instagram`, `fin.radar`, `fin.useaflow`, `af.overview`, `af.base`, `af.flowinf`, `af.products`, `af.youtube`, `af.mercado`, `af.favoritos`) e `access` = menu que precisa ter para ler (RLS por `public.can`). A Home e os Avisos não usam o bloco porque já têm a própria análise.
- Escritos todo dia pela tarefa agendada do Claude **"Análise e Avisos FlowFinance"** (parte D), sem API paga: para cada tela ela consulta os dados com SQL, compara com o período equivalente e grava o texto.

## Assistente de IA (chat em todos os painéis, só perfil admin)

- Botão redondo no canto inferior direito de `/financeiro/`, `/afiliados/`, `/biancode/` e `/equipe/` (`assets/flow-chat.js` e `.css`). Aparece só para `app_admins.role = 'admin'`; a função também recusa qualquer outro perfil.
- `supabase/functions/flow-chat/`: Claude **Sonnet 5.5** (`claude-sonnet-5-5`, com fallback automático do servidor em caso de recusa) num laço de ferramentas:
  - **Consultas (rodam na hora):** `list_tables`, `describe_table`, `run_sql`. O SQL roda com o papel `flow_chat_reader` (só SELECT, sem tabelas sensíveis: logins, chaves, tokens, `app_admins`, `partner_users`, conversas), em transação somente leitura, 8 s de limite e até 200 linhas.
  - **Ações (só com o botão Confirmar):** `add_expense` e `update_expense` (`monthly_expenses`) e `run_sync` (Kiwify, Hotmart, TMB, YouTube, Instagram, horas de dev., análise financeira, resumo de avisos). O assistente para e o painel mostra um card com Confirmar/Cancelar; a ação roda com o login de quem clicou (as regras do banco valem) e um clique duplo não executa duas vezes.
- Histórico por pessoa em `chat_conversations` (☰ no topo do chat lista e apaga conversas). Migration `20261215_flow_chat.sql`.
- Tabela nova não entra sozinha nas consultas: rode de novo o bloco "grants" da migration para liberá-la (ou deixe de fora se for sensível).
- **Secret necessária:** `ANTHROPIC_API_KEY` (Supabase → Edge Functions → Secrets). Sem ela o chat responde "Falta a secret ANTHROPIC_API_KEY". Checagem: POST `{ "action": "ping" }` na função devolve quantas tabelas o assistente enxerga e se a chave existe.
- Custo: cada pergunta faz de 2 a ~6 chamadas ao modelo (consultas + resposta), na conta da API da Anthropic.

## Quantos softwares cada cliente usa (Saúde dos clientes)

- Painel **Quantos softwares cada cliente usa** na Saúde dos clientes: clientes únicos (por e-mail) com 1, 2 ou 3 softwares, com a opção **Assinatura em dia agora** (softwares ativos ao mesmo tempo) ou **Já compraram (histórico)**, e as combinações (ex.: Flow Pages + Flow Tracking). O botão leva à lista de quem usa 2 ou mais. Função `health_mix()` (migration `20261028_health_mix.sql`), sobre a view `customer_software`.

## Velocidade

- **Policies (RLS)**: sempre `using ((select public.can(array[...])))`, com o `select` em volta. Sem ele o Postgres chama a função para cada linha (afiliados levava 0,6 s a 4 s; com ele, 14 ms). Migration `20261015_rls_initplan.sql`.
- **Cards Trello** lê a visão `trello_cards_list` (só as colunas da tela, ~0,77 MB em vez de 1,86 MB).
- **Cache da aba** (sessionStorage): Financeiro, Cards Trello e Instagram mostram na hora o que já tinham e atualizam por trás; o perfil de acesso (`flow_access_v1`) também fica guardado e é conferido por trás (se mudou, a página recarrega).
