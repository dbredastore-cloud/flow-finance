-- Assistente de IA (chat) dos painéis — Edge Function flow-chat.
--
-- 1) chat_conversations: histórico de cada conversa (mensagens no formato da API do Claude) e, quando o assistente
--    propõe uma ação que grava algo, a ação pendente aguardando o botão Confirmar. Cada pessoa só vê as próprias.
-- 2) flow_chat_reader: papel sem login usado pela função para rodar as consultas que o Claude escreve. Só tem SELECT
--    nas tabelas/visões públicas não sensíveis; a função ainda roda cada consulta numa transação somente leitura,
--    com limite de tempo e de linhas. Tabelas novas NÃO entram sozinhas: rode o bloco "grants" de novo para incluí-las.

create table if not exists public.chat_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text,
  messages    jsonb not null default '[]'::jsonb,
  pending     jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists chat_conversations_user_idx on public.chat_conversations (user_id, updated_at desc);

alter table public.chat_conversations enable row level security;
drop policy if exists chat_own_select on public.chat_conversations;
create policy chat_own_select on public.chat_conversations for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists chat_own_delete on public.chat_conversations;
create policy chat_own_delete on public.chat_conversations for delete to authenticated using (user_id = (select auth.uid()));
-- Inserir/alterar só pela Edge Function (service role).

-- Papel somente leitura para as consultas do assistente.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'flow_chat_reader') then
    create role flow_chat_reader nologin bypassrls;
  end if;
end $$;
grant flow_chat_reader to postgres;
grant usage on schema public to flow_chat_reader;

-- grants
do $$
declare
  t record;
  excluded text[] := array[
    'login_attempts', 'auth_mail_log', 'usage_api_keys', 'app_admins', 'partner_users', 'story_reader_tickets',
    'instagram_connections', 'youtube_connections', 'instagram_connect_states', 'youtube_connect_states',
    'chat_conversations', 'ui_prefs'
  ];
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    if t.relname = any (excluded) then
      execute format('revoke all on public.%I from flow_chat_reader', t.relname);
    else
      execute format('grant select on public.%I to flow_chat_reader', t.relname);
    end if;
  end loop;
end $$;
