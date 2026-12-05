"use client";

import type { ReactNode } from "react";

export function mascaraCpf(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function mascaraData(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

export function mascaraTelefone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function Campo(props: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  tipo?: string;
  placeholder?: string;
  dica?: string;
  lista?: string;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "tel" | "email";
  max?: number;
}) {
  return (
    <label className="block">
      <span className="rotulo">{props.rotulo}</span>
      <input
        className="campo"
        type={props.tipo ?? "text"}
        value={props.valor}
        placeholder={props.placeholder}
        list={props.lista}
        autoComplete={props.autoComplete}
        inputMode={props.inputMode}
        maxLength={props.max}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {props.dica && <span className="mt-1 block text-xs text-slate-500">{props.dica}</span>}
    </label>
  );
}

/** Lista de opções em cartões (escolha única) */
export function Opcoes<T extends string | number | boolean>(props: {
  rotulo?: string;
  opcoes: { valor: T; titulo: string; descricao?: ReactNode; desabilitada?: boolean }[];
  valor: T | null | undefined;
  onChange: (v: T) => void;
  colunas?: 1 | 2 | 3;
}) {
  const grid = props.colunas === 3 ? "sm:grid-cols-3" : props.colunas === 2 ? "sm:grid-cols-2" : "";
  return (
    <fieldset>
      {props.rotulo && <legend className="rotulo">{props.rotulo}</legend>}
      <div className={`grid gap-2 ${grid}`}>
        {props.opcoes.map((o) => {
          const ativa = props.valor === o.valor;
          return (
            <button
              type="button"
              key={String(o.valor)}
              disabled={o.desabilitada}
              onClick={() => props.onChange(o.valor)}
              className={`opcao ${ativa ? "opcao-ativa" : ""} disabled:cursor-not-allowed disabled:opacity-50`}
              aria-pressed={ativa}
            >
              <span
                className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${ativa ? "border-mata-700 bg-mata-700 shadow-[inset_0_0_0_2px_white]" : "border-slate-400"}`}
              />
              <span>
                <span className="block font-medium">{o.titulo}</span>
                {o.descricao && <span className="mt-0.5 block text-sm text-slate-600">{o.descricao}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Escolha múltipla em "chips" */
export function Chips(props: { rotulo?: string; opcoes: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      {props.rotulo && <legend className="rotulo">{props.rotulo}</legend>}
      <div className="flex flex-wrap gap-2">
        {props.opcoes.map((o) => {
          const ativo = props.valor.includes(o);
          return (
            <button
              type="button"
              key={o}
              className={`chip ${ativo ? "chip-ativo" : ""}`}
              aria-pressed={ativo}
              onClick={() => props.onChange(ativo ? props.valor.filter((x) => x !== o) : [...props.valor, o])}
            >
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SimNao(props: { rotulo: string; valor: boolean | null | undefined; onChange: (v: boolean) => void; sim?: string; nao?: string }) {
  return (
    <Opcoes<boolean>
      rotulo={props.rotulo}
      colunas={2}
      valor={props.valor}
      onChange={props.onChange}
      opcoes={[
        { valor: true, titulo: props.sim ?? "Sim" },
        { valor: false, titulo: props.nao ?? "Não" },
      ]}
    />
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "erro" | "ok" | "atencao"; children: ReactNode }) {
  const cor = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    erro: "border-rose-200 bg-rose-50 text-rose-900",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
    atencao: "border-amber-200 bg-amber-50 text-amber-900",
  }[tipo];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cor}`}>{children}</div>;
}

/** "IMPORTANTE: para o embarque é necessário levar documento oficial com foto (RG, CNH ou passaporte)." */
export function AvisoDocFoto() {
  return (
    <Aviso tipo="atencao">
      <b>IMPORTANTE:</b> para o embarque é necessário levar <b>documento oficial com foto</b> (RG, CNH ou passaporte).
    </Aviso>
  );
}
