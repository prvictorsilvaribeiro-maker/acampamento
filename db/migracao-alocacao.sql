-- Aviso de alocação por quartos (Gestão → Envios)
alter table inscricoes add column if not exists whatsapp_alocacao_em timestamptz;
