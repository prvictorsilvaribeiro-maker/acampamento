import Link from "next/link";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { idadeNoAcampamento } from "@/lib/regras";
import type { Quarto } from "@/lib/tipos";
import { SeletorQuarto } from "../inscricao/[numero]/acoes";
import { BotaoDistribuir, ExcluirQuarto, NovoQuarto } from "./cliente";

type Pessoa = { id: string; numero: number; nome: string; sexo: "M" | "F"; data_nascimento: string; faixa: string; status: string; quarto_id: string | null };

export default async function Quartos() {
  const sql = db();
  const cfg = await getConfig();
  const quartos = await sql<(Quarto & { ocupacao: number })[]>`
    select q.*, (select count(*)::int from inscricoes x where x.quarto_id = q.id) ocupacao from quartos q order by q.sexo, q.nome`;
  const pessoas = await sql<Pessoa[]>`
    select id, numero, nome, sexo, data_nascimento, faixa, status, quarto_id from inscricoes
    where status in ('confirmada','aguardando_pagamento','aguardando_aprovacao') order by nome`;
  const sem = pessoas.filter((p) => !p.quarto_id);
  const vagas = (s: "M" | "F") => quartos.filter((q) => q.sexo === s).reduce((t, q) => t + q.capacidade, 0);
  const pessoasSexo = (s: "M" | "F") => pessoas.filter((p) => p.sexo === s).length;

  return (
    <div className="space-y-5">
      <div className="cartao space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Quartos</h2>
            <p className="text-sm text-slate-600">
              Masculino: {pessoasSexo("M")} pessoas / {vagas("M")} camas · Feminino: {pessoasSexo("F")} pessoas / {vagas("F")} camas
            </p>
          </div>
          <BotaoDistribuir />
        </div>
        <p className="text-xs text-slate-500">
          A distribuição automática coloca quem está sem quarto (aprovados e confirmados, exceto conselheiros) em quartos do mesmo sexo,
          sem misturar menores de 18 com maiores sempre que possível. Depois é só ajustar à mão.
        </p>
        <NovoQuarto />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {quartos.map((q) => {
          const ocupantes = pessoas.filter((p) => p.quarto_id === q.id);
          return (
            <div key={q.id} className="cartao space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{q.nome}</h3>
                  <p className="text-xs text-slate-500">
                    {q.sexo === "F" ? "Feminino" : "Masculino"} · {q.ocupacao}/{q.capacidade}
                    {q.conselheiro ? ` · Conselheiro(a): ${q.conselheiro}` : ""}
                  </p>
                </div>
                <ExcluirQuarto id={q.id} />
              </div>
              <div className="h-1.5 rounded-full bg-slate-100">
                <div className={`h-1.5 rounded-full ${q.ocupacao >= q.capacidade ? "bg-rose-500" : "bg-mata-600"}`} style={{ width: `${Math.min(100, (q.ocupacao / q.capacidade) * 100)}%` }} />
              </div>
              <ul className="space-y-1 text-sm">
                {ocupantes.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <Link className="hover:underline" href={`/gestao/inscricao/${p.numero}`}>{p.nome}</Link>
                    <span className="text-xs text-slate-500">{idadeNoAcampamento(p.data_nascimento, cfg)} anos · {p.faixa}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {quartos.length === 0 && <p className="text-sm text-slate-500">Nenhum quarto cadastrado ainda.</p>}
      </div>

      {sem.length > 0 && (
        <div className="cartao">
          <h3 className="mb-3 font-semibold">Sem quarto ({sem.length})</h3>
          <ul className="divide-y divide-slate-100">
            {sem.map((p) => (
              <li key={p.id} className="grid items-center gap-2 py-2 sm:grid-cols-[1fr_260px]">
                <span className="text-sm">
                  <Link className="font-medium hover:underline" href={`/gestao/inscricao/${p.numero}`}>{p.nome}</Link>
                  <span className="text-xs text-slate-500"> · {p.sexo === "F" ? "Fem." : "Masc."} · {idadeNoAcampamento(p.data_nascimento, cfg)} anos · {p.faixa}</span>
                </span>
                <SeletorQuarto inscricaoId={p.id} atual={null} sexo={p.sexo} quartos={quartos} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
