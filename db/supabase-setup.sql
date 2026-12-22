-- =====================================================================
-- Acampamento de Verão · Juv IPBSB — setup completo do banco (Supabase)
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez sem duplicar.
-- 1) Estrutura  2) Configuração inicial  3) Primeiro administrador
-- =====================================================================

-- =====================================================================
-- 1) ESTRUTURA
-- =====================================================================
create extension if not exists pgcrypto;

-- Configuração do evento (linha única, id = 1)
create table if not exists configuracao (
  id                    int primary key default 1 check (id = 1),
  nome_evento           text not null default 'Acampamento de Verão 2027',
  local_evento          text not null default 'Gileade',
  data_inicio           date not null,
  data_fim              date not null,
  vagas                 int  not null default 200,
  valor_onibus          numeric(10,2) not null default 50,
  -- [{ "grupo": 1, "abertura": "2026-12-22", "fechamento": "2027-01-11" }, ...]
  janelas_grupos        jsonb not null,
  -- [{ "ate": "2027-01-11", "valor": 450 }, ...]  (lote definido pela data de envio da inscrição)
  lotes                 jsonb not null,
  prazo_pagamento_dias  int  not null default 5,
  email_contato         text not null default 'juvipbsb@gmail.com',
  regras_texto          text not null default '',
  link_grupo_whatsapp   text not null default '',
  mensagens             jsonb not null default '{}',
  atualizado_em         timestamptz not null default now()
);

create table if not exists quartos (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  sexo        text not null check (sexo in ('M','F')),
  capacidade  int  not null default 8,
  conselheiro text,
  criado_em   timestamptz not null default now()
);

create sequence if not exists inscricao_numero_seq start 1001;

create table if not exists inscricoes (
  id                     uuid primary key default gen_random_uuid(),
  numero                 int unique not null default nextval('inscricao_numero_seq'),
  status                 text not null default 'iniciada' check (status in
                           ('iniciada','aguardando_documentacao','aguardando_aprovacao','lista_espera',
                            'aguardando_pagamento','confirmada','rejeitada','cancelada')),
  etapa                  int  not null default 0,          -- última etapa do formulário salva
  token_hash             text not null,                    -- sha256 do token de acesso do inscrito
  privacidade_aceita_em  timestamptz,

  email                  text not null,
  grupo                  int  check (grupo in (1,2,3)),
  vinculo_grupo2         text,                             -- juventude | irmao | namorado | noivo
  vinculo_nome           text,                             -- nome do inscrito do grupo 1 (quando vínculo)
  visitante              boolean,
  convidado_por          text,

  nome                   text,
  nome_busca             text,                             -- nome normalizado (sem acento, minúsculo)
  sexo                   text check (sexo in ('M','F')),
  data_nascimento        date,
  cpf                    text,                             -- só dígitos
  telefone               text,

  faixa                  text check (faixa in ('UPA','UMP','CONSELHEIRO')),
  gincana                boolean,
  transporte             text check (transporte in ('onibus','proprio')),  -- vai de ônibus da igreja ou por conta própria

  -- responsável (obrigatório para menores de 18 na data do acampamento)
  resp_nome              text,
  resp_cpf               text,
  resp_parentesco        text,
  resp_telefone          text,
  resp_email             text,
  -- contato de emergência (maiores de idade)
  emergencia_nome        text,
  emergencia_telefone    text,

  saude                  jsonb not null default '{}'::jsonb,
  viagem                 jsonb not null default '{}'::jsonb,  -- dados do formulário oficial de autorização de viagem

  -- aceites (evidência: data/hora, IP, user agent e hash do texto aceito)
  aceites                jsonb not null default '{}'::jsonb,

  enviada_em             timestamptz,                      -- quando concluiu o formulário
  lote                   int,
  valor_inscricao        numeric(10,2),
  valor_onibus           numeric(10,2),
  valor_ajuste           numeric(10,2) not null default 0, -- desconto/bolsa (negativo) definido pela gestão
  motivo_rejeicao        text,
  aprovada_em            timestamptz,
  aprovada_por           text,
  pagamento_confirmado_em timestamptz,
  pagamento_confirmado_por text,
  quarto_id              uuid references quartos(id) on delete set null,
  observacoes_gestao     text,
  whatsapp_cobranca_em   timestamptz,                      -- quando a mensagem de cobrança foi aberta no WhatsApp
  whatsapp_confirmacao_em timestamptz,                     -- quando a mensagem de confirmação foi aberta no WhatsApp
  whatsapp_espera_em     timestamptz,                      -- quando o aviso de lista de espera foi aberto no WhatsApp
  whatsapp_lembrete_em   timestamptz,                      -- quando o último lembrete de pagamento foi enviado
  whatsapp_alocacao_em   timestamptz,                      -- quando o aviso de alocação por quartos foi enviado

  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);

create index if not exists inscricoes_cpf_idx on inscricoes (cpf);
create index if not exists inscricoes_status_idx on inscricoes (status);
create index if not exists inscricoes_nome_busca_idx on inscricoes (nome_busca);

-- Arquivos: termo de viagem assinado no gov.br (enviado pelo inscrito) e comprovantes de pagamento (anexados pela organização)
create table if not exists documentos (
  id            uuid primary key default gen_random_uuid(),
  inscricao_id  uuid not null references inscricoes(id) on delete cascade,
  tipo          text not null check (tipo in ('autorizacao_viagem','comprovante_pagamento')),
  nome_arquivo  text not null,
  mime          text not null,
  tamanho       int  not null,
  conteudo      bytea not null,
  sha256        text not null,
  enviado_por   text not null,              -- 'inscrito' ou e-mail do organizador
  status        text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  observacao    text,
  criado_em     timestamptz not null default now()
);
create index if not exists documentos_inscricao_idx on documentos (inscricao_id);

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

create table if not exists organizadores (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  email       text unique not null,
  senha_hash  text not null,
  papel       text not null default 'organizador' check (papel in ('admin','organizador')),
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- Histórico de ações (auditoria — exigência de segurança da LGPD)
create table if not exists historico (
  id            bigserial primary key,
  inscricao_id  uuid references inscricoes(id) on delete cascade,
  autor         text not null,
  acao          text not null,
  detalhe       text,
  criado_em     timestamptz not null default now()
);
create index if not exists historico_inscricao_idx on historico (inscricao_id);

-- Supabase: o app acessa o banco só pelo servidor (conexão direta). Bloqueie a API pública:
alter table configuracao  enable row level security;
alter table quartos       enable row level security;
alter table inscricoes    enable row level security;
alter table documentos    enable row level security;
alter table pagamentos    enable row level security;
alter table organizadores enable row level security;
alter table historico     enable row level security;
-- (sem policies = nenhuma leitura pela anon key; a conexão Postgres do servidor ignora RLS como dona das tabelas)


-- =====================================================================
-- 2) CONFIGURAÇÃO INICIAL DO EVENTO
--    Datas de 2027 espelhando 2026. Ajuste depois em Gestão > Configuração.
-- =====================================================================
insert into configuracao (id, nome_evento, local_evento, data_inicio, data_fim, vagas, valor_onibus,
                          janelas_grupos, lotes, prazo_pagamento_dias, email_contato, regras_texto)
values (
  1, 'Acampamento de Verão 2027 - Juv IPBSB', 'Gileade', '2027-02-05', '2027-02-09', 200, 50,
  '[{"grupo":1,"abertura":"2026-12-22","fechamento":"2027-01-11"},
    {"grupo":2,"abertura":"2027-01-12","fechamento":"2027-01-25"},
    {"grupo":3,"abertura":"2027-01-26","fechamento":"2027-02-01"}]'::jsonb,
  '[{"ate":"2027-01-11","valor":450},
    {"ate":"2027-01-25","valor":460},
    {"ate":"2027-02-01","valor":470}]'::jsonb,
  5, 'juvipbsb@gmail.com',
  E'1. A ida ao acampamento acontece no primeiro dia do evento. Não é permitido ir apenas para passar o dia ou para visitação.\n2. A inscrição só é efetivada com o pagamento dentro do prazo informado.\n3. Respeite os horários da programação, de silêncio e de refeições.\n4. É proibido o uso de bebidas alcoólicas, cigarros e qualquer substância ilícita.\n5. Rapazes e moças ficam em alojamentos separados; não é permitido entrar no alojamento do sexo oposto.\n6. Zele pelo patrimônio do local; danos serão cobrados do responsável.\n7. Siga as orientações dos conselheiros e da organização.'
)
on conflict (id) do nothing;

-- =====================================================================
-- 3) PRIMEIRO ADMINISTRADOR
--    TROQUE o nome, o e-mail e a senha abaixo antes de rodar.
--    A senha é gravada com bcrypt (crypt + gen_salt('bf')), compatível com o login do app.
-- =====================================================================
insert into organizadores (nome, email, senha_hash, papel)
values ('Victor Ribeiro', lower('seu-email@exemplo.com'), crypt('TROQUE-ESTA-SENHA', gen_salt('bf', 10)), 'admin')
on conflict (email) do update
  set senha_hash = excluded.senha_hash, papel = 'admin', ativo = true;
