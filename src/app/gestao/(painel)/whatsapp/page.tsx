import Link from "next/link";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { urlBase } from "@/lib/acesso";
import { codigoComprovante } from "@/lib/codigo";
import { contatoWhatsApp, emailsInscricao, mensagemWhatsApp, type TipoMensagem } from "@/lib/whatsapp";
import { formatarDataHora, formatarReais, valorTotal } from "@/lib/regras";
import type { Inscricao } from "@/lib/tipos";
import { MensagemWhatsApp } from "../inscricao/[numero]/acoes";

export default async function FilaWhatsapp(props: PageProps<"/gestao/whatsapp">) {
  const sp = await props.searchParams;
  const verEnviadas = sp.enviadas === "1";
  const cfg = await getConfig();
  const base = await urlBase();
  const sql = db();
  const cobrancas = await sql<Inscricao[]>`
    select * from inscricoes where status = 'aguardando_pagamento'
      ${verEnviadas ? sql`` : sql`and whatsapp_cobranca_em is null`} order by aprovada_em`;
  const confirmacoes = await sql<Inscricao[]>`
    select * from inscricoes where status = 'confirmada'
      ${verEnviadas ? sql`` : sql`and whatsapp_confirmacao_em is null`} order by pagamento_confirmado_em`;

  // lembrete de pagamento: só depois da migração (coluna whatsapp_lembrete_em); pula quem já pagou 100%
  const [{ temLembrete, temPag }] = await sql<{ temLembrete: boolean; temPag: boolean }[]>`
    select exists (select 1 from information_schema.columns where table_name = 'inscricoes' and column_name = 'whatsapp_lembrete_em') "temLembrete",
           to_regclass('public.pagamentos') is not null "temPag"`;
  const lembretes = temLembrete
    ? await sql<Inscricao[]>`
        select i.* from inscricoes i where i.status = 'aguardando_pagamento'
          ${verEnviadas ? sql`` : sql`and i.whatsapp_lembrete_em is null`}
          ${temPag ? sql`and (select coalesce(sum(p.valor), 0) from pagamentos p where p.inscricao_id = i.id)
                             < coalesce(i.valor_inscricao,0) + coalesce(i.valor_onibus,0) + i.valor_ajuste` : sql``}
        order by i.numero`
    : [];

  // aviso de alocação: quem se inscreveu depois do N-ésimo inscrito (ordem de envio do formulário)
  const aPartir = Math.max(1, Number(sp.a_partir) || 110);
  const [{ temAlocacao }] = await sql<{ temAlocacao: boolean }[]>`
    select exists (select 1 from information_schema.columns where table_name = 'inscricoes' and column_name = 'whatsapp_alocacao_em') "temAlocacao"`;
  const alocacoes = temAlocacao
    ? await sql<Inscricao[]>`
        select * from (
          select i.*, row_number() over (order by i.enviada_em, i.numero) as ordem
          from inscricoes i where i.status <> 'iniciada' and i.enviada_em is not null
        ) x
        where x.ordem > ${aPartir} and x.status not in ('rejeitada', 'cancelada')
          ${verEnviadas ? sql`` : sql`and x.whatsapp_alocacao_em is null`}
        order by x.ordem`
    : [];

  const esperas = await sql<Inscricao[]>`
    select * from inscricoes where status = 'lista_espera'
      ${verEnviadas ? sql`` : sql`and whatsapp_espera_em is null`} order by enviada_em`;

  const bloco = (titulo: string, tipo: TipoMensagem, lista: Inscricao[]) => (
    <details className="group/bloco rounded-2xl bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <h2 className="text-base font-bold sm:text-lg">{titulo}</h2>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${lista.length ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{lista.length}</span>
          <span className="text-slate-400 transition-transform group-open/bloco:rotate-180">▾</span>
        </span>
      </summary>
      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-3">
      {lista.length === 0 && <p className="px-1 text-sm text-slate-500">Nada pendente aqui.</p>}
      {lista.map((i) => {
        const zap = contatoWhatsApp(i, cfg);
        const enviadaEm = tipo === "cobranca" ? i.whatsapp_cobranca_em : tipo === "lembrete" ? (i.whatsapp_lembrete_em ?? null)
          : tipo === "alocacao" ? (i.whatsapp_alocacao_em ?? null)
          : tipo === "confirmacao" ? i.whatsapp_confirmacao_em : i.whatsapp_espera_em;
        return (
          <details key={i.id} className="cartao group">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span>
                <b>{i.nome}</b> <span className="text-sm text-slate-500">· nº {i.numero} · {formatarReais(valorTotal(i))}</span>
                <span className="block text-xs text-slate-500">
                  Para: {zap.menor ? `${i.resp_nome} (${i.resp_parentesco})` : i.nome}
                  {enviadaEm ? ` · enviada em ${formatarDataHora(enviadaEm)}` : ""}
                </span>
              </span>
              <span className="text-sm font-medium text-mata-700 group-open:hidden">Abrir mensagem</span>
            </summary>
            <div className="mt-3">
              <MensagemWhatsApp compacto id={i.id} tipo={tipo} titulo="" telefone={zap.telefone} emails={emailsInscricao(i)} enviadaEm={enviadaEm}
                texto={mensagemWhatsApp(tipo, i, cfg, base, codigoComprovante(i.numero))} />
              <Link href={`/gestao/inscricao/${i.numero}`} className="mt-2 inline-block text-xs text-mata-700 hover:underline">Ver inscrição</Link>
            </div>
          </details>
        );
      })}
      </div>
    </details>
  );

  return (
    <div className="space-y-6">
      <div className="cartao flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Fila de envios</h2>
          <p className="text-sm text-slate-600">
            Use “Enviar por e-mail” (o app já envia na hora) ou “Abrir no WhatsApp” (a conversa abre sem salvar o contato, com a mensagem pronta).
            A mensagem sai da fila quando é enviada por e-mail, aberta no WhatsApp ou marcada como enviada.
          </p>
        </div>
        <Link className="btn-secundario" href={verEnviadas ? "/gestao/whatsapp" : "/gestao/whatsapp?enviadas=1"}>
          {verEnviadas ? "Mostrar só pendentes" : "Mostrar também as enviadas"}
        </Link>
      </div>
      {bloco("Cobranças (inscrições aprovadas)", "cobranca", cobrancas)}
      {temLembrete
        ? bloco("Último lembrete de pagamento (aguardando pagamento, ainda não 100% pagas)", "lembrete", lembretes)
        : <p className="cartao text-sm text-slate-600">Para usar o <b>último lembrete de pagamento</b>, rode no Supabase o SQL <code>db/migracao-lembrete.sql</code>.</p>}
      {bloco("Confirmações (pagamento recebido)", "confirmacao", confirmacoes)}
      {bloco("Avisos de lista de espera", "espera", esperas)}
      {temAlocacao ? (
        <div className="space-y-2">
          {bloco(`Aviso de alocação por quartos (a partir do ${aPartir + 1}º inscrito)`, "alocacao", alocacoes)}
          <form className="flex flex-wrap items-center gap-2 px-1 text-xs text-slate-600">
            {verEnviadas && <input type="hidden" name="enviadas" value="1" />}
            Contar a partir do inscrito nº
            <input name="a_partir" type="number" min={1} defaultValue={aPartir} className="campo w-20 py-1 text-xs" />
            <button className="btn-secundario py-1 text-xs">Atualizar</button>
            <span>(ordem de envio do formulário; rejeitadas e canceladas não recebem)</span>
          </form>
        </div>
      ) : (
        <p className="cartao text-sm text-slate-600">Para usar o <b>aviso de alocação por quartos</b>, rode no Supabase o SQL <code>db/migracao-alocacao.sql</code>.</p>
      )}
    </div>
  );
}
