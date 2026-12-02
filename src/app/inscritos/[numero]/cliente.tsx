"use client";

import { useState, useTransition } from "react";
import { enviarLinkAcesso } from "../actions";
import { Aviso } from "@/components/ui";

export function PedirLink({ numero }: { numero: number }) {
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="space-y-3">
      <button
        className="btn-primario"
        disabled={pendente || msg?.ok}
        onClick={() => iniciar(async () => {
          const r = await enviarLinkAcesso(numero);
          setMsg({ ok: r.ok, texto: r.mensagem });
        })}
      >
        {pendente ? "Enviando…" : "Enviar link de acesso por e-mail"}
      </button>
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.texto}</Aviso>}
    </div>
  );
}
