import Link from "next/link";
import { db } from "@/lib/db";
import { getConfig, vagasOcupadas } from "@/lib/config";
import { formatarDataHora, idadeNoAcampamento, precisaAutorizacaoViagem } from "@/lib/regras";
import type { Inscricao, Quarto } from "@/lib/tipos";
import { ChamarDaLista } from "../inscricao/[numero]/acoes";

type QuartoLivre = Quarto & { ocupacao: number };

export default async function ListaEspera(props: PageProps<"/gestao/lista-espera">) {
  const sp = await props.searchParams;
  const sexo = sp.sexo === "M" || sp.sexo === "F" ? sp.sexo : "";
  const cfg = await getConfig();
  const sql = db();
  const quartos = await sql<QuartoLivre[]>`
    select q.*, (select count(*)::int from inscricoes x where x.quarto_id = q.id) ocupacao from quartos q order by q.sexo, q.nome`;
  const espera = await sql<(Inscricao & { tem_doc: boolean })[]>`
    select i.*, exists(select 1 from documentos d where d.inscricao_id = i.id and d.tipo = 'autorizacao_viagem' and d.status <> 'recusado') tem_doc
    from inscricoes i where i.status = 'lista_espera' ${sexo ? sql`and i.sexo = ${sexo}` : sql``}
    order by i.enviada_em`;
  const ocupadas = await vagasOcupadas();
  // quem já foi aprovado/confirmado mas ainda está sem quarto também vai precisar de cama
  const [semQuarto] = await sql<{ m: number; f: number }[]>`
    select count(*) filter (where sexo = 'M')::int m, count(*) filter (where sexo = 'F')::int f from inscricoes
    where quarto_id is null and status in ('aguardando_pagamento','confirmada') and faixa <> 'CONSELHEIRO'`;

  const livres = (s: "M" | "F") => quartos.filter((q) => q.sexo === s).map((q) => ({ ...q, livres: Math.max(0, q.capacidade - q.ocupacao) }));
  const resumo = (s: "M" | "F") => {
    const l = livres(s);
    const total = l.reduce((t, q) => t + q.livres, 0);
    const pendentes = s === "M" ? semQuarto.m : semQuarto.f;
    return { lista: l.filter((q) => q.livres > 0), total, pendentes, saldo: total - pendentes };
  };
  const m = resumo("M");
  const f = resumo("F");

  return (
    <div className="space-y-5">
      <div className="cartao space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Lista de espera</h2>
            <p className="text-sm text-slate-600">
              Quando as vagas enchem ({ocupadas} de {cfg.vagas} ocupadas agora), as novas inscrições entram aqui. Chame quem couber nos quartos, sem
              precisar seguir a ordem. Quem é chamado vai direto para “Aguardando pagamento” e a cobrança entra na fila do WhatsApp.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["F", "Feminino", f], ["M", "Masculino", m]] as const).map(([s, rotulo, r]) => (
            <div key={s} className="rounded-xl border border-slate-200 p-4 text-sm">
              <p className="font-semibold">{rotulo}</p>
              <p className="mt-1 text-2xl font-bold text-mata-800">{Math.max(0, r.saldo)} <span className="text-sm font-medium text-slate-500">cama(s) para chamar</span></p>
              <p className="text-xs text-slate-500">
                {r.total} livre(s) nos quartos{r.pendentes ? ` − ${r.pendentes} aprovado(s) ainda sem quarto` : ""}
              </p>
              {r.lista.length > 0 && (
                <p className="mt-2 text-xs text-slate-600">{r.lista.map((q) => `${q.nome}: ${q.livres}`).join(" · ")}</p>
              )}
            </div>
          ))}
        </div>
        {quartos.length === 0 && (
          <p className="text-sm text-amber-700">Cadastre os quartos em <Link className="underline" href="/gestao/quartos">Quartos</Link> para ver as camas livres.</p>
        )}
        <div className="flex gap-2 text-sm">
          {[["", "Todos"], ["F", "Feminino"], ["M", "Masculino"]].map(([v, l]) => (
            <Link key={v} href={v ? `/gestao/lista-espera?sexo=${v}` : "/gestao/lista-espera"}
              className={`rounded-full px-3 py-1.5 ${sexo === v ? "bg-mata-700 text-white" : "bg-white ring-1 ring-slate-200"}`}>{l}</Link>
          ))}
        </div>
      </div>

      {espera.length === 0 && <p className="cartao text-sm text-slate-500">Ninguém na lista de espera{sexo ? " com esse filtro" : ""}.</p>}
      <div className="space-y-3">
        {espera.map((i, k) => {
          const idade = idadeNoAcampamento(i.data_nascimento, cfg);
          const quartosDoSexo = livres(i.sexo === "F" ? "F" : "M").filter((q) => q.livres > 0).map((q) => ({ id: q.id, nome: q.nome, livres: q.livres }));
          const docPendente = precisaAutorizacaoViagem(i, cfg) && !i.tem_doc;
          return (
            <div key={i.id} className="cartao grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <p>
                  <span className="mr-2 text-xs text-slate-400">{k + 1}º a chegar</span>
                  <Link href={`/gestao/inscricao/${i.numero}`} className="font-semibold text-mata-800 hover:underline">{i.nome}</Link>
                  <span className="text-sm text-slate-500"> · nº {i.numero}</span>
                </p>
                <p className="text-sm text-slate-600">
                  {i.sexo === "F" ? "Feminino" : "Masculino"} · {idade} anos · {i.faixa} · Grupo {i.grupo}
                  {i.transporte === "onibus" ? " · ônibus" : ""} · enviada {formatarDataHora(i.enviada_em)}
                </p>
                {docPendente && <p className="mt-1 text-xs text-amber-700">Menor de 16 no ônibus: ainda sem autorização de viagem (ao chamar, fica aguardando o documento).</p>}
                {!i.whatsapp_espera_em && <p className="mt-1 text-xs text-slate-500">Aviso de lista de espera ainda não enviado no WhatsApp.</p>}
              </div>
              <ChamarDaLista id={i.id} quartos={quartosDoSexo} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
