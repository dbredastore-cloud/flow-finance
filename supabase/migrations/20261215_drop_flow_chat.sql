-- Assistente de IA (chat) removido dos painéis: a API do Claude é paga por uso e o assistente não será usado.
-- Desfaz 20261215_flow_chat.sql: apaga o histórico de conversas e o papel somente leitura das consultas.
drop table if exists public.chat_conversations;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'flow_chat_reader') then
    execute 'drop owned by flow_chat_reader';
    execute 'drop role flow_chat_reader';
  end if;
end $$;
