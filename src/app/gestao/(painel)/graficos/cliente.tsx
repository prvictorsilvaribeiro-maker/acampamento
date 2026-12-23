"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Status } from "@/lib/tipos";

export type LinhaGrafico = {
  numero: number;
  nome: string;
  status: Status;
  statusLabel: string;
  v: Record<string, string | null>;
  det: Record<string, string>;
};

type Dimensao = { chave: string; titulo: string; ordem?: string[]; nota?: string };

// ordem fixa das categorias: a cor acompanha a categoria, não a posição no ranking
const DIMENSOES: Dimensao[] = [
  { chave: "faixa", titulo: "UPA / UMP / Conselheiro", ordem: ["UPA", "UMP", "Conselheiro"] },
  { chave: "gincana", titulo: "Gincana", ordem: ["Sim", "Não"], nota: "Só quem é da UMP responde à gincana." },
  { chave: "idade", titulo: "Idade" },
  { chave: "membro", titulo: "Membro da IPBsb", ordem: ["Sim", "Não"], nota: "Membro = inscrito no Grupo 1." },
  { chave: "grupo", titulo: "Grupo de inscrição", ordem: ["Grupo 1", "Grupo 2", "Grupo 3"] },
  { chave: "sexo", titulo: "Sexo", ordem: ["Masculino", "Feminino"] },
  { chave: "transporte", titulo: "Transporte", ordem: ["Ônibus", "Por conta própria"] },
  { chave: "status", titulo: "Situação da inscrição" },
  { chave: "pagamento", titulo: "Pagamento", ordem: ["100% pago", "Pago em parte", "Nada pago"], nota: "Só inscrições aprovadas (aguardando pagamento ou confirmadas)." },
  { chave: "lote", titulo: "Lote", ordem: ["Lote 1", "Lote 2", "Lote 3"] },
  { chave: "saude", titulo: "Alergia ou condição de saúde", ordem: ["Sim", "Não"] },
  { chave: "alimentacao", titulo: "Restrição alimentar", ordem: ["Sim", "Não"] },
  { chave: "atividade", titulo: "Restrição para atividade física", ordem: ["Com restrição", "Sem restrição"] },
  { chave: "quarto", titulo: "Quarto definido", ordem: ["Com quarto", "Sem quarto"] },
];

const BASES: { chave: string; titulo: string; status: Status[] | null }[] = [
  { chave: "ativas", titulo: "Inscrições ativas", status: ["aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento", "confirmada"] },
  { chave: "confirmadas", titulo: "Só confirmadas", status: ["confirmada"] },
  { chave: "espera", titulo: "Ativas + lista de espera", status: ["aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento", "confirmada", "lista_espera"] },
  { chave: "todas", titulo: "Todas (inclui rejeitadas e canceladas)", status: null },
];

const CORES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const MAX_FATIAS = 8;

function fatiaPath(cx: number, cy: number, r: number, ri: number, a0: number, a1: number) {
  const p = (a: number, rr: number) => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)];
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(a0, r), [x1, y1] = p(a1, r), [x2, y2] = p(a1, ri), [x3, y3] = p(a0, ri);
  return `M${x0} ${y0} A${r} ${r} 0 ${grande} 1 ${x1} ${y1} L${x2} ${y2} A${ri} ${ri} 0 ${grande} 0 ${x3} ${y3} Z`;
}

export function Graficos({ linhas }: { linhas: LinhaGrafico[] }) {
  const [dim, setDim] = useState("faixa");
  const [base, setBase] = useState("ativas");
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const d = DIMENSOES.find((x) => x.chave === dim)!;
  const b = BASES.find((x) => x.chave === base)!;

  const { categorias, semDado, total } = useMemo(() => {
    const doBase = linhas.filter((l) => !b.status || b.status.includes(l.status));
    const grupos = new Map<string, LinhaGrafico[]>();
    let semDado = 0;
    for (const l of doBase) {
      const v = l.v[dim];
      if (!v) { semDado++; continue; }
      grupos.set(v, [...(grupos.get(v) ?? []), l]);
    }
    const nomes = [...grupos.keys()].sort((x, y) => {
      if (d.ordem) return (d.ordem.indexOf(x) + 1 || 99) - (d.ordem.indexOf(y) + 1 || 99) || x.localeCompare(y);
      if (dim === "idade") return parseInt(x) - parseInt(y);
      return grupos.get(y)!.length - grupos.get(x)!.length;
    });
    const categorias = nomes.map((nome, k) => ({ nome, itens: grupos.get(nome)!, cor: CORES[k % CORES.length] }));
    return { categorias, semDado, total: categorias.reduce((s, c) => s + c.itens.length, 0) };
  }, [linhas, dim, b, d]);

  const pizza = categorias.length <= MAX_FATIAS && dim !== "idade";
  const selecionada = categorias.find((c) => c.nome === sel) ?? null;
  const pct = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0).toString().replace(".", ",");
  const trocar = (fn: () => void) => { fn(); setSel(null); };

  const fatias = categorias.map((c, k) => {
    const antes = categorias.slice(0, k).reduce((s, x) => s + x.itens.length, 0);
    const a0 = (antes / (total || 1)) * Math.PI * 2;
    return { ...c, a0, a1: a0 + (c.itens.length / (total || 1)) * Math.PI * 2 };
  });
  const maior = Math.max(1, ...categorias.map((c) => c.itens.length));

  return (
    <div className="space-y-4">
      <section className="cartao grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="rotulo">Ver por</span>
          <select className="campo" value={dim} onChange={(e) => trocar(() => setDim(e.target.value))}>
            {DIMENSOES.map((x) => <option key={x.chave} value={x.chave}>{x.titulo}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="rotulo">Quais inscrições</span>
          <select className="campo" value={base} onChange={(e) => trocar(() => setBase(e.target.value))}>
            {BASES.map((x) => <option key={x.chave} value={x.chave}>{x.titulo}</option>)}
          </select>
        </label>
      </section>

      <section className="cartao space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{d.titulo}</h2>
          <span className="text-sm text-slate-600">{total} inscrições{semDado ? ` · ${semDado} sem essa informação` : ""}</span>
        </div>
        {d.nota && <p className="-mt-2 text-xs text-slate-500">{d.nota}</p>}

        {total === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma inscrição para mostrar.</p>
        ) : (
          <div className={pizza ? "grid items-center gap-6 md:grid-cols-[260px_1fr]" : ""}>
            {pizza && (
              <svg viewBox="0 0 260 260" className="mx-auto w-full max-w-[260px]" role="img" aria-label={`Gráfico de ${d.titulo}`}>
                {fatias.length === 1 ? (
                  <circle cx="130" cy="130" r="90" fill="none" stroke={fatias[0].cor} strokeWidth="60"
                    className="cursor-pointer" onClick={() => setSel(sel === fatias[0].nome ? null : fatias[0].nome)} />
                ) : fatias.map((f) => {
                  const ativo = sel === f.nome || hover === f.nome;
                  const meio = (f.a0 + f.a1) / 2;
                  const dx = sel === f.nome ? Math.sin(meio) * 6 : 0, dy = sel === f.nome ? -Math.cos(meio) * 6 : 0;
                  return (
                    <path key={f.nome} d={fatiaPath(130, 130, ativo ? 124 : 120, 62, f.a0, f.a1)} fill={f.cor}
                      transform={`translate(${dx} ${dy})`} stroke="#fff" strokeWidth="2"
                      opacity={sel && sel !== f.nome ? 0.35 : 1} className="cursor-pointer transition-opacity"
                      onMouseEnter={() => setHover(f.nome)} onMouseLeave={() => setHover(null)}
                      onClick={() => setSel(sel === f.nome ? null : f.nome)}>
                      <title>{`${f.nome}: ${f.itens.length} (${pct(f.itens.length)}%)`}</title>
                    </path>
                  );
                })}
                <text x="130" y="126" textAnchor="middle" className="pointer-events-none fill-slate-900 text-[28px] font-bold">
                  {(categorias.find((c) => c.nome === (hover ?? sel))?.itens.length) ?? total}
                </text>
                <text x="130" y="148" textAnchor="middle" className="pointer-events-none fill-slate-500 text-[12px]">
                  {hover ?? sel ?? "inscrições"}
                </text>
              </svg>
            )}
            <ul className="space-y-1">
              {categorias.map((c) => (
                <li key={c.nome}>
                  <button type="button" onClick={() => setSel(sel === c.nome ? null : c.nome)}
                    onMouseEnter={() => setHover(c.nome)} onMouseLeave={() => setHover(null)}
                    className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 text-left text-sm ${sel === c.nome ? "bg-slate-100" : "hover:bg-slate-50"}`}>
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      {pizza && <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: c.cor }} />}
                      {c.nome}
                    </span>
                    <span className="tabular-nums text-slate-700"><b>{c.itens.length}</b> · {pct(c.itens.length)}%</span>
                    {!pizza && (
                      <span className="col-span-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-[#257de0]" style={{ width: `${(c.itens.length / maior) * 100}%` }} />
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-slate-500">Toque numa fatia ou num item da lista para ver as inscrições.</p>
      </section>

      {selecionada && (
        <section className="cartao space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">
              {d.titulo}: {selecionada.nome} <span className="text-slate-500">({selecionada.itens.length})</span>
            </h3>
            <button className="text-sm text-slate-600 hover:underline" onClick={() => setSel(null)}>Fechar</button>
          </div>
          <ul className="divide-y divide-slate-100 text-sm">
            {selecionada.itens.map((l) => (
              <li key={l.numero}>
                <Link href={`/gestao/inscricao/${l.numero}`} className="flex items-center justify-between gap-3 py-2 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="text-slate-500">nº {l.numero}</span> · <b>{l.nome}</b>
                    {l.det[dim] && <span className="mt-0.5 block text-xs text-amber-800">{l.det[dim]}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-600">{l.statusLabel}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
