-- Último lembrete de pagamento (Gestão → Envios)
alter table inscricoes add column if not exists whatsapp_lembrete_em timestamptz;
