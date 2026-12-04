-- Lista de espera: rode uma vez no SQL Editor do Supabase (banco que já existe).
alter table inscricoes add column if not exists whatsapp_espera_em timestamptz;

alter table inscricoes drop constraint if exists inscricoes_status_check;
alter table inscricoes add constraint inscricoes_status_check check (status in
  ('iniciada','aguardando_documentacao','aguardando_aprovacao','lista_espera',
   'aguardando_pagamento','confirmada','rejeitada','cancelada'));
