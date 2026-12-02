"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { criarQuarto, distribuirQuartos, excluirQuarto } from "@/app/gestao/actions";
import { Aviso } from "@/components/ui";

export function NovoQuarto() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form
      ref={form}
      className="grid gap-2 sm:grid-cols-[1.2fr_0.8fr_0.6fr_1.2fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        iniciar(async () => {
          const r = await criarQuarto(fd);
          setMsg(r);
          if (r.ok) { form.current?.reset(); router.refresh(); }
        });
      }}
    >
      <label className="text-xs"><span className="rotulo">Nome do quarto</span><input name="nome" className="campo py-2 text-sm" placeholder="Ex.: Chalé 3" /></label>
      <label className="text-xs"><span className="rotulo">Sexo</span>
        <select name="sexo" className="campo py-2 text-sm"><option value="F">Feminino</option><option value="M">Masculino</option></select>
      </label>
      <label className="text-xs"><span className="rotulo">Camas</span><input name="capacidade" type="number" min={1} defaultValue={8} className="campo py-2 text-sm" /></label>
      <label className="text-xs"><span className="rotulo">Conselheiro(a)</span><input name="conselheiro" className="campo py-2 text-sm" /></label>
      <button className="btn-primario py-2" disabled={pendente}>Adicionar</button>
      {msg && !msg.ok && <div className="sm:col-span-5"><Aviso tipo="erro">{msg.mensagem}</Aviso></div>}
    </form>
  );
}

export function BotaoDistribuir() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex items-center gap-3">
      {msg && <span className="text-sm text-slate-600">{msg}</span>}
      <button className="btn-primario" disabled={pendente} onClick={() => iniciar(async () => {
        const r = await distribuirQuartos();
        setMsg(r.mensagem);
        router.refresh();
      })}>
        {pendente ? "Distribuindo…" : "Distribuir automaticamente"}
      </button>
    </div>
  );
}

export function ExcluirQuarto({ id }: { id: string }) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [pendente, iniciar] = useTransition();
  return confirmar ? (
    <span className="flex gap-1">
      <button className="text-xs font-semibold text-rose-700" disabled={pendente} onClick={() => iniciar(async () => { await excluirQuarto(id); router.refresh(); })}>Excluir</button>
      <button className="text-xs text-slate-500" onClick={() => setConfirmar(false)}>Não</button>
    </span>
  ) : (
    <button className="text-xs text-slate-400 hover:text-rose-700" onClick={() => setConfirmar(true)}>Excluir</button>
  );
}
