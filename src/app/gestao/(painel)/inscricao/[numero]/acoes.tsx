"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ajustarValor, aprovar, atribuirQuarto, avaliarDocumento, cancelar, chamarDaLista, confirmarPagamento, enviarLinkPorEmail, marcarWhatsapp, enviarMensagemEmail,
  moverParaListaEspera, reabrirAnalise,
  rejeitar, salvarObservacao,
} from "@/app/gestao/actions";
import type { Quarto, Status } from "@/lib/tipos";
import { Aviso } from "@/components/ui";

type Msg = { ok: boolean; mensagem: string } | null;

function useAcao() {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const rodar = (fn: () => Promise<{ ok: boolean; mensagem: string }>) =>
    iniciar(async () => {
      const r = await fn();
      setMsg(r);
      if (r.ok) router.refresh();
    });
  return { msg, pendente, rodar };
}

export function Acoes({ id, status, ajuste, textoRejeicao }: { id: string; status: Status; ajuste: number; textoRejeicao: string }) {
  const { msg, pendente, rodar } = useAcao();
  const [motivo, setMotivo] = useState("");
  const [modo, setModo] = useState<"" | "rejeitar" | "cancelar" | "ajuste" | "pagamento">("");
  const [valorAjuste, setValorAjuste] = useState(String(ajuste ?? 0));
  const [arquivo, setArquivo] = useState<File | null>(null);

  return (
    <section className="cartao space-y-3">
      <h3 className="font-semibold">Ações</h3>
      <div className="flex flex-wrap gap-2">
        {status === "aguardando_aprovacao" && (
          <button className="btn-primario" disabled={pendente} onClick={() => rodar(() => aprovar(id))}>Aprovar</button>
        )}
        {status === "lista_espera" && (
          <button className="btn-primario" disabled={pendente} onClick={() => rodar(() => chamarDaLista(id, null))}>Chamar da lista de espera</button>
        )}
        {["aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento"].includes(status) && (
          <button className="btn-secundario" disabled={pendente} onClick={() => rodar(() => moverParaListaEspera(id))}>Mover para lista de espera</button>
        )}
        {status === "aguardando_pagamento" && (
          <>
            <button className="btn-primario" disabled={pendente} onClick={() => setModo("pagamento")}>Confirmar pagamento</button>
          </>
        )}
        {["aguardando_aprovacao", "aguardando_documentacao", "aguardando_pagamento", "lista_espera", "iniciada"].includes(status) && (
          <button className="btn-secundario" disabled={pendente} onClick={() => { setModo("rejeitar"); setMotivo(textoRejeicao); }}>Rejeitar</button>
        )}
        {["rejeitada", "cancelada", "aguardando_documentacao"].includes(status) && (
          <button className="btn-secundario" disabled={pendente} onClick={() => rodar(() => reabrirAnalise(id))}>Voltar para análise</button>
        )}
        {!["iniciada", "cancelada", "rejeitada"].includes(status) && (
          <button className="btn-secundario" disabled={pendente} onClick={() => setModo("ajuste")}>Ajustar valor</button>
        )}
        <button className="btn-secundario" disabled={pendente} onClick={() => rodar(() => enviarLinkPorEmail(id))}>Enviar link por e-mail</button>
        {!["cancelada", "rejeitada"].includes(status) && (
          <button className="btn-secundario text-rose-700" disabled={pendente} onClick={() => { setModo("cancelar"); setMotivo(""); }}>Cancelar inscrição</button>
        )}
      </div>

      {((modo === "rejeitar" && !["rejeitada", "cancelada", "confirmada"].includes(status)) || (modo === "cancelar" && status !== "cancelada")) && (
        <div className="space-y-2">
          {modo === "rejeitar" && <p className="text-xs text-slate-500">Mensagem enviada por e-mail ao inscrito (pode editar):</p>}
          <textarea className={`campo text-sm ${modo === "rejeitar" ? "h-56" : "h-20"}`} placeholder={modo === "rejeitar" ? "Mensagem ao inscrito" : "Motivo do cancelamento (interno)"}
            value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button className="btn-perigo" disabled={pendente}
            onClick={() => rodar(() => (modo === "rejeitar" ? rejeitar(id, motivo) : cancelar(id, motivo)))}>
            {modo === "rejeitar" ? "Confirmar rejeição" : "Confirmar cancelamento"}
          </button>
        </div>
      )}
      {modo === "ajuste" && !["iniciada", "cancelada", "rejeitada"].includes(status) && (
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="rotulo">Ajuste em R$ (negativo = desconto/bolsa)</span>
            <input className="campo" type="number" step="0.01" value={valorAjuste} onChange={(e) => setValorAjuste(e.target.value)} />
          </label>
          <input className="campo text-sm" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button className="btn-primario" disabled={pendente} onClick={() => rodar(() => ajustarValor(id, Number(valorAjuste), motivo))}>Salvar ajuste</button>
        </div>
      )}
      {modo === "pagamento" && status === "aguardando_pagamento" && (
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="rotulo">Comprovante recebido no WhatsApp (opcional: PDF, JPG ou PNG)</span>
            <input type="file" accept="application/pdf,image/png,image/jpeg" className="text-sm" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          </label>
          <button className="btn-primario" disabled={pendente} onClick={() => {
            const fd = new FormData();
            fd.set("id", id);
            if (arquivo) fd.set("arquivo", arquivo);
            rodar(() => confirmarPagamento(fd));
          }}>Confirmar pagamento</button>
        </div>
      )}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </section>
  );
}

export function AvaliarDocumento({ id, status }: { id: string; status: string }) {
  const { msg, pendente, rodar } = useAcao();
  const [obs, setObs] = useState("");
  if (status !== "pendente")
    return <p className={`text-xs font-semibold ${status === "aprovado" ? "text-emerald-700" : "text-rose-700"}`}>{status === "aprovado" ? "Aprovado" : "Recusado"}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className="campo flex-1 py-1.5 text-sm" placeholder="Observação (vai ao inscrito se recusar)" value={obs} onChange={(e) => setObs(e.target.value)} />
      <button className="btn-primario py-1.5" disabled={pendente} onClick={() => rodar(() => avaliarDocumento(id, true, obs))}>Aprovar</button>
      <button className="btn-secundario py-1.5" disabled={pendente} onClick={() => rodar(() => avaliarDocumento(id, false, obs))}>Recusar</button>
      {msg && !msg.ok && <span className="text-xs text-rose-700">{msg.mensagem}</span>}
    </div>
  );
}

export function SeletorQuarto({ inscricaoId, atual, sexo, quartos }: {
  inscricaoId: string; atual: string | null; sexo: string | null; quartos: (Quarto & { ocupacao: number })[];
}) {
  const { msg, pendente, rodar } = useAcao();
  const opcoes = quartos.filter((q) => q.sexo === sexo);
  return (
    <div className="space-y-2">
      <select className="campo text-sm" disabled={pendente} defaultValue={atual ?? ""}
        onChange={(e) => rodar(() => atribuirQuarto(inscricaoId, e.target.value || null))}>
        <option value="">Sem quarto</option>
        {opcoes.map((q) => (
          <option key={q.id} value={q.id}>{q.nome} ({q.ocupacao}/{q.capacidade})</option>
        ))}
      </select>
      {opcoes.length === 0 && <p className="text-xs text-slate-500">Nenhum quarto cadastrado para este sexo.</p>}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </div>
  );
}

export function Observacao({ id, texto }: { id: string; texto: string }) {
  const { msg, pendente, rodar } = useAcao();
  const [v, setV] = useState(texto);
  return (
    <div className="space-y-2">
      <textarea className="campo h-20 text-sm" value={v} onChange={(e) => setV(e.target.value)} placeholder="Só a organização vê" />
      <button className="btn-secundario py-1.5" disabled={pendente} onClick={() => rodar(() => salvarObservacao(id, v))}>Salvar</button>
      {msg && <span className="ml-2 text-xs text-slate-500">{msg.mensagem}</span>}
    </div>
  );
}

export function MensagemWhatsApp({ id, tipo, titulo, texto, telefone, emails, enviadaEm, compacto }: {
  id: string; tipo: "cobranca" | "confirmacao" | "espera"; titulo: string; texto: string; telefone: string;
  emails: string[]; enviadaEm: string | null; compacto?: boolean;
}) {
  const router = useRouter();
  const [v, setV] = useState(texto);
  const [copiado, setCopiado] = useState(false);
  const [enviada, setEnviada] = useState(!!enviadaEm);
  const [confirmarEmail, setConfirmarEmail] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const marcar = (ok: boolean) => iniciar(async () => {
    await marcarWhatsapp(id, tipo, ok);
    setEnviada(ok);
    router.refresh();
  });
  const mandarEmail = () => iniciar(async () => {
    const r = await enviarMensagemEmail(id, tipo, v);
    setMsg(r);
    setConfirmarEmail(false);
    if (r.ok) { setEnviada(true); router.refresh(); }
  });
  return (
    <section className={compacto ? "space-y-3" : "cartao space-y-3"}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{titulo}</h3>
        {enviada && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Enviada</span>}
      </div>
      <textarea className="campo h-56 text-sm" value={v} onChange={(e) => setV(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {emails.length > 0 && (confirmarEmail ? (
          <>
            <button className="btn-primario" disabled={pendente} onClick={mandarEmail}>{pendente ? "Enviando…" : "Confirmar envio do e-mail"}</button>
            <button className="btn-secundario" disabled={pendente} onClick={() => setConfirmarEmail(false)}>Voltar</button>
          </>
        ) : (
          <button className="btn-primario" onClick={() => { setConfirmarEmail(true); setMsg(null); }}>Enviar por e-mail</button>
        ))}
        {telefone && (
          <a className="btn-secundario" target="_blank" rel="noreferrer" onClick={() => marcar(true)}
            href={`https://wa.me/${telefone}?text=${encodeURIComponent(v)}`}>Abrir no WhatsApp</a>
        )}
        <button className="btn-secundario" onClick={async () => {
          await navigator.clipboard.writeText(v);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        }}>{copiado ? "Copiado!" : "Copiar mensagem"}</button>
        {enviada
          ? <button className="btn-secundario" onClick={() => marcar(false)}>Desmarcar envio</button>
          : <button className="btn-secundario" onClick={() => marcar(true)}>Marcar como enviada</button>}
      </div>
      {confirmarEmail && <p className="text-sm text-slate-700">O texto acima vai por e-mail para <b>{emails.join(" e ")}</b>.</p>}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
      <p className="text-xs text-slate-500">
        {emails.length ? `E-mail: ${emails.join(", ")}. ` : "Sem e-mail cadastrado. "}
        {telefone ? `WhatsApp: abre a conversa com +${telefone} sem precisar salvar o contato.` : "Sem telefone cadastrado."}
      </p>
    </section>
  );
}

export function ChamarDaLista({ id, quartos }: { id: string; quartos: { id: string; nome: string; livres: number }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const [quarto, setQuarto] = useState("");
  const chamar = () =>
    iniciar(async () => {
      const r = await chamarDaLista(id, quarto || null);
      setMsg(r);
      // dá tempo de ler a confirmação antes de a pessoa sair da lista
      if (r.ok) setTimeout(() => router.refresh(), 3000);
    });
  return (
    <div className="space-y-2">
      {msg?.ok ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <select className="campo w-auto py-2 text-sm" value={quarto} onChange={(e) => setQuarto(e.target.value)}>
            <option value="">Sem quarto por enquanto</option>
            {quartos.map((q) => <option key={q.id} value={q.id}>{q.nome} ({q.livres} livre{q.livres === 1 ? "" : "s"})</option>)}
          </select>
          <button className="btn-primario py-2" disabled={pendente} onClick={chamar}>{pendente ? "Chamando…" : "Chamar"}</button>
        </div>
      )}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </div>
  );
}
