-- Pagamentos (parcelas) registrados pela organização, cada um com seu comprovante
create table if not exists pagamentos (
  id             uuid primary key default gen_random_uuid(),
  inscricao_id   uuid not null references inscricoes(id) on delete cascade,
  valor          numeric(10,2) not null check (valor > 0),
  pago_em        date not null,
  documento_id   uuid references documentos(id) on delete set null,
  observacao     text,
  registrado_por text not null,
  criado_em      timestamptz not null default now()
);
create index if not exists pagamentos_inscricao_idx on pagamentos (inscricao_id);
alter table pagamentos enable row level security;

-- Inscrições já confirmadas antes deste controle contam como 100% pagas
insert into pagamentos (inscricao_id, valor, pago_em, observacao, registrado_por)
select i.id,
       coalesce(i.valor_inscricao,0) + coalesce(i.valor_onibus,0) + coalesce(i.valor_ajuste,0),
       coalesce((i.pagamento_confirmado_em at time zone 'America/Sao_Paulo')::date, current_date),
       'Pagamento confirmado antes do controle de parcelas', coalesce(i.pagamento_confirmado_por, 'migração')
from inscricoes i
where i.status = 'confirmada'
  and coalesce(i.valor_inscricao,0) + coalesce(i.valor_onibus,0) + coalesce(i.valor_ajuste,0) > 0
  and not exists (select 1 from pagamentos p where p.inscricao_id = i.id);
