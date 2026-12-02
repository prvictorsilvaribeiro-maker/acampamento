"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enviarDocumento } from "@/app/inscritos/actions";
import { Aviso } from "./ui";

export function UploadDocumento({
  numero,
  tipo,
  rotulo,
  aceita,
  aoConcluir,
}: {
  numero: number;
  tipo: "autorizacao_viagem" | "comprovante_pagamento";
  rotulo: string;
  aceita: string;
  aoConcluir?: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar() {
    const arquivo = ref.current?.files?.[0];
    if (!arquivo) return setMsg({ ok: false, texto: "Selecione o arquivo." });
    const fd = new FormData();
    fd.set("numero", String(numero));
    fd.set("tipo", tipo);
    fd.set("arquivo", arquivo);
    iniciar(async () => {
      const r = await enviarDocumento(fd);
      setMsg({ ok: r.ok, texto: r.mensagem });
      if (r.ok) {
        router.refresh();
        aoConcluir?.();
      }
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-mata-500 bg-mata-50/60 p-4">
      <p className="text-sm font-semibold">{rotulo}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn-secundario cursor-pointer">
          Escolher arquivo
          <input ref={ref} type="file" accept={aceita} className="hidden" onChange={(e) => setNome(e.target.files?.[0]?.name ?? null)} />
        </label>
        <span className="text-sm text-slate-600">{nome ?? "Nenhum arquivo selecionado"}</span>
      </div>
      <button type="button" className="btn-primario" disabled={pendente || !nome} onClick={enviar}>
        {pendente ? "Enviando…" : "Enviar arquivo"}
      </button>
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.texto}</Aviso>}
    </div>
  );
}

export function UploadViagem({ numero, aoConcluir }: { numero: number; aoConcluir?: () => void }) {
  return (
    <UploadDocumento
      numero={numero}
      tipo="autorizacao_viagem"
      rotulo="Enviar autorização assinada no gov.br (PDF, até 4 MB)"
      aceita="application/pdf"
      aoConcluir={aoConcluir}
    />
  );
}
