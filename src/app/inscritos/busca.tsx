"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buscarInscricoes, type ResultadoBusca } from "./actions";
import { STATUS_COR, STATUS_LABEL } from "@/lib/tipos";
import { Aviso } from "@/components/ui";

export function Busca() {
  const [termo, setTermo] = useState("");
  const [itens, setItens] = useState<ResultadoBusca[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await buscarInscricoes(termo);
      if (!r.ok) {
        setErro(r.erro ?? "Não foi possível buscar.");
        setItens(null);
      } else setItens(r.itens);
    });
  }

  return (
    <div className="mt-4 space-y-4">
      <form onSubmit={buscar} className="flex gap-2">
        <input className="campo" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Ex.: 1042, 222.222.123-11 ou Daniel Gouvea" />
        <button className="btn-primario" disabled={pendente || termo.trim().length < 3}>{pendente ? "…" : "Buscar"}</button>
      </form>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {itens && itens.length === 0 && <Aviso>Nenhuma inscrição encontrada.</Aviso>}
      {itens && itens.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {itens.map((i) => (
            <li key={i.numero}>
              <Link href={`/inscritos/${i.numero}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
                <span>
                  <span className="font-semibold">nº {i.numero}</span> · {i.nome}
                  <span className="block text-xs text-slate-500">{i.email}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COR[i.status]}`}>{STATUS_LABEL[i.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
