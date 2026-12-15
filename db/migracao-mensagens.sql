-- Modelos de mensagem editáveis (Gestão → Mensagens)
alter table configuracao add column if not exists mensagens jsonb not null default '{}';
