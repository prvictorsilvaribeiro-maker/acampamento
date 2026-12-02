"use client";

import { useState, useTransition } from "react";
import type { DadosViagem } from "@/lib/tipos";
import { salvarDadosViagem } from "@/app/inscritos/actions";
import { Aviso, Campo } from "./ui";
import { UploadViagem } from "./upload-viagem";

const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

function SeletorUF({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      <select className="campo" value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">UF</option>
        {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
      </select>
    </label>
  );
}

/** Autorização de viagem (menor de 16 no ônibus): dados do formulário oficial → baixar PDF → assinar no gov.br → enviar */
export function FluxoViagem({ numero, inicial, parentesco, aoConcluir }: {
  numero: number; inicial: DadosViagem; parentesco: string; aoConcluir?: () => void;
}) {
  const [d, setD] = useState<DadosViagem>({ mesmo_endereco: true, uf: "DF", ...inicial });
  const [salvo, setSalvo] = useState(!!inicial.resp_rg);
  const [editando, setEditando] = useState(!inicial.resp_rg);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const set = (p: Partial<DadosViagem>) => setD((o) => ({ ...o, ...p }));

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <b className="text-sm">1. Dados do formulário oficial</b>
          {salvo && !editando && <button type="button" className="text-sm font-medium text-mata-700 hover:underline" onClick={() => setEditando(true)}>Editar</button>}
        </div>
        {!editando ? (
          <p className="mt-1 text-sm text-slate-600">Preenchido ✓ — o formulário oficial do CNJ já sai com estes dados.</p>
        ) : (
          <div className="mt-3 space-y-4">
            <p className="text-sm text-slate-600">
              O formulário oficial de autorização de viagem pede alguns dados a mais. Eles só são usados neste documento.
            </p>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-semibold">Responsável ({parentesco || "mãe, pai ou responsável"})</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo rotulo="RG (nº)" valor={d.resp_rg ?? ""} onChange={(v) => set({ resp_rg: v })} />
                <Campo rotulo="Órgão expedidor" valor={d.resp_rg_orgao ?? ""} onChange={(v) => set({ resp_rg_orgao: v })} placeholder="SSP/DF" />
                <Campo rotulo="Data de expedição" tipo="date" valor={d.resp_rg_data ?? ""} onChange={(v) => set({ resp_rg_data: v })} />
              </div>
              <Campo rotulo="Endereço" valor={d.endereco ?? ""} onChange={(v) => set({ endereco: v })} placeholder="Rua, número, complemento, bairro" />
              <div className="grid grid-cols-[1fr_110px] gap-3">
                <Campo rotulo="Cidade" valor={d.cidade ?? ""} onChange={(v) => set({ cidade: v })} />
                <SeletorUF rotulo="UF" valor={d.uf ?? ""} onChange={(v) => set({ uf: v })} />
              </div>
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-semibold">Acampante</legend>
              <Campo rotulo="Naturalidade (cidade/UF onde nasceu)" valor={d.menor_naturalidade ?? ""} onChange={(v) => set({ menor_naturalidade: v })} placeholder="Brasília/DF" />
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo rotulo="RG (deixe vazio se não tiver)" valor={d.menor_rg ?? ""} onChange={(v) => set({ menor_rg: v })} />
                <Campo rotulo="Órgão expedidor" valor={d.menor_rg_orgao ?? ""} onChange={(v) => set({ menor_rg_orgao: v })} />
                <Campo rotulo="Data de expedição" tipo="date" valor={d.menor_rg_data ?? ""} onChange={(v) => set({ menor_rg_data: v })} />
              </div>
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-mata-700" checked={d.mesmo_endereco !== false} onChange={(e) => set({ mesmo_endereco: e.target.checked })} />
                Mora no mesmo endereço do responsável
              </label>
              {d.mesmo_endereco === false && (
                <>
                  <Campo rotulo="Endereço do acampante" valor={d.menor_endereco ?? ""} onChange={(v) => set({ menor_endereco: v })} />
                  <div className="grid grid-cols-[1fr_110px] gap-3">
                    <Campo rotulo="Cidade" valor={d.menor_cidade ?? ""} onChange={(v) => set({ menor_cidade: v })} />
                    <SeletorUF rotulo="UF" valor={d.menor_uf ?? ""} onChange={(v) => set({ menor_uf: v })} />
                  </div>
                </>
              )}
            </fieldset>
            <button type="button" className="btn-primario" disabled={pendente} onClick={() => iniciar(async () => {
              const r = await salvarDadosViagem(numero, d);
              setMsg({ ok: r.ok, texto: r.mensagem });
              if (r.ok) { setSalvo(true); setEditando(false); }
            })}>
              {pendente ? "Salvando…" : "Salvar dados"}
            </button>
            {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.texto}</Aviso>}
          </div>
        )}
      </section>

      <section className={`space-y-3 rounded-xl border border-slate-200 p-4 ${salvo && !editando ? "" : "pointer-events-none opacity-50"}`}>
        <b className="text-sm">2. Baixe o formulário oficial já preenchido</b>
        <p className="text-sm text-slate-600">Modelo oficial do CNJ de autorização de viagem nacional para menor de 16 anos desacompanhado.</p>
        <a className="btn-secundario" href={`/api/inscricao/${numero}/pdf/viagem`} target="_blank">Baixar autorização (PDF)</a>
      </section>

      <section className={`space-y-3 rounded-xl border border-slate-200 p-4 ${salvo && !editando ? "" : "pointer-events-none opacity-50"}`}>
        <b className="text-sm">3. Assine no gov.br</b>
        <p className="text-sm text-slate-600">
          Entre no Assinador gov.br com a conta do responsável (nível prata ou ouro), envie o PDF, posicione a assinatura e baixe o arquivo assinado.
        </p>
        <a className="btn-secundario" href="https://assinador.iti.br/" target="_blank" rel="noreferrer">Abrir Assinador gov.br</a>
      </section>

      <section className={`space-y-3 ${salvo && !editando ? "" : "pointer-events-none opacity-50"}`}>
        <b className="block px-1 text-sm">4. Envie aqui o PDF assinado</b>
        <UploadViagem numero={numero} aoConcluir={aoConcluir} />
      </section>
    </div>
  );
}
