"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { salvarModeloMensagem } from "@/app/gestao/actions";
import { preencherModelo, type TipoModelo } from "@/lib/mensagens";
import { Aviso } from "@/components/ui";

export function EditorModelo({ tipo, titulo, quando, texto, padrao, personalizado, exemploMaior, exemploMenor, podeEditar }: {
  tipo: TipoModelo; titulo: string; quando: string; texto: string; padrao: string; personalizado: boolean;
  exemploMaior: Record<string, string>; exemploMenor: Record<string, string>; podeEditar: boolean;
}) {
  const router = useRouter();
  const [v, setV] = useState(texto);
  const [menor, setMenor] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const salvar = (t: string) => iniciar(async () => {
    const r = await salvarModeloMensagem(tipo, t);
    setMsg(r);
    if (r.ok) { setV(t.trim() ? t : padrao); router.refresh(); }
  });
  const alterado = v !== texto;
  return (
    <section className="cartao space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">{titulo}</h3>
          <p className="text-xs text-slate-500">{quando}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${personalizado ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
          {personalizado ? "Personalizada" : "Padrão"}
        </span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Texto</span>
          <textarea className="campo h-72 font-mono text-xs" value={v} readOnly={!podeEditar}
            onChange={(e) => { setV(e.target.value); setMsg(null); }} />
        </label>
        <div className="text-sm">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-medium">Como fica</span>
            {tipo !== "rejeicao" && (
              <span className="flex gap-1 text-xs">
                <button type="button" onClick={() => setMenor(false)} className={`rounded px-2 py-0.5 ${!menor ? "bg-mata-100 text-mata-800" : "text-slate-500"}`}>Maior de idade</button>
                <button type="button" onClick={() => setMenor(true)} className={`rounded px-2 py-0.5 ${menor ? "bg-mata-100 text-mata-800" : "text-slate-500"}`}>Menor (vai ao responsável)</button>
              </span>
            )}
          </div>
          <div className="h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-[#e7f6e1] p-3 text-xs text-slate-800">
            {preencherModelo(v, menor ? exemploMenor : exemploMaior)}
          </div>
        </div>
      </div>
      {podeEditar && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-primario" disabled={pendente || !alterado} onClick={() => salvar(v)}>Salvar</button>
          {alterado && <button className="btn-secundario" disabled={pendente} onClick={() => { setV(texto); setMsg(null); }}>Desfazer alterações</button>}
          {personalizado && <button className="btn-secundario" disabled={pendente} onClick={() => salvar("")}>Voltar ao texto padrão</button>}
        </div>
      )}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </section>
  );
}
