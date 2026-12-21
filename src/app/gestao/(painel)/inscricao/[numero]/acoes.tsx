"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ajustarValor, aprovar, atribuirQuarto, avaliarDocumento, cancelar, chamarDaLista, confirmarPagamento, enviarLinkPorEmail, marcarWhatsapp, enviarMensagemEmail, lerValorComprovante, registrarPagamento, removerPagamento, anexarAutorizacaoGestao,
  moverParaListaEspera, reabrirAnalise,
  rejeitar, salvarObservacao,
} from "@/app/gestao/actions";
import type { Quarto, Status } from "@/lib/tipos";
import { Aviso } from "@/components/ui";
import { formatarReais } from "@/lib/regras";
import type { TipoMensagem } from "@/lib/whatsapp";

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

export function Acoes({ id, status, ajuste, textoRejeicao, pago, total, valorInscricao, valorOnibus }: {
  id: string; status: Status; ajuste: number; textoRejeicao: string; pago: number; total: number;
  valorInscricao: number; valorOnibus: number;
}) {
  const { msg, pendente, rodar } = useAcao();
  const [motivo, setMotivo] = useState("");
  const [modo, setModo] = useState<"" | "rejeitar" | "cancelar" | "ajuste" | "pagamento">("");
  const [valorAjuste, setValorAjuste] = useState(String(ajuste ?? 0));
  const [pct, setPct] = useState("");
  const [baseDesc, setBaseDesc] = useState<"inscricao" | "total">("inscricao");
  const aplicarPct = (p: string, b: "inscricao" | "total") => {
    setPct(p);
    setBaseDesc(b);
    const n = Number(p.replace(",", "."));
    if (!p || !Number.isFinite(n)) return;
    const base = b === "inscricao" ? valorInscricao : valorInscricao + valorOnibus;
    setValorAjuste(String(-Math.round(base * n) / 100));
    setMotivo(`Desconto de ${p.replace(".", ",")}% sobre ${b === "inscricao" ? "a inscrição" : "o total"}`);
  };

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
            <button className="btn-primario" disabled={pendente} onClick={() => setModo("pagamento")}>Confirmar inscrição (pago)</button>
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
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
            <label className="block text-sm">
              <span className="rotulo">Desconto (%)</span>
              <input className="campo" inputMode="decimal" placeholder="Ex.: 15" value={pct} onChange={(e) => aplicarPct(e.target.value, baseDesc)} />
            </label>
            <label className="block text-sm">
              <span className="rotulo">Sobre</span>
              <select className="campo" value={baseDesc} onChange={(e) => aplicarPct(pct, e.target.value as "inscricao" | "total")}>
                <option value="inscricao">Inscrição ({formatarReais(valorInscricao)})</option>
                <option value="total">Inscrição + ônibus ({formatarReais(valorInscricao + valorOnibus)})</option>
              </select>
            </label>
            <p className="col-span-2 text-xs text-slate-500">Calcula o ajuste abaixo sozinho. Pode conferir ou mudar antes de salvar.</p>
          </div>
          <label className="block text-sm">
            <span className="rotulo">Ajuste em R$ (negativo = desconto/bolsa)</span>
            <input className="campo" type="number" step="0.01" value={valorAjuste} onChange={(e) => { setValorAjuste(e.target.value); setPct(""); }} />
          </label>
          <p className="text-sm text-slate-700">
            Novo total: <b>{formatarReais(valorInscricao + valorOnibus + (Number(valorAjuste) || 0))}</b>
          </p>
          <input className="campo text-sm" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button className="btn-primario" disabled={pendente} onClick={() => rodar(() => ajustarValor(id, Number(valorAjuste), motivo))}>Salvar ajuste</button>
        </div>
      )}
      {modo === "pagamento" && status === "aguardando_pagamento" && (
        <div className="space-y-2">
          {total - pago > 0.009 ? (
            <Aviso tipo="erro">
              Pago até agora: <b>{formatarReais(pago)}</b> de {formatarReais(total)}. Ainda falta <b>{formatarReais(total - pago)}</b>.
              Confirme só se a organização decidiu aceitar assim.
            </Aviso>
          ) : (
            <p className="text-sm text-slate-700">Pago: <b>{formatarReais(pago)}</b> de {formatarReais(total)} (100%).</p>
          )}
          <button className="btn-primario" disabled={pendente} onClick={() => {
            const fd = new FormData();
            fd.set("id", id);
            rodar(() => confirmarPagamento(fd));
          }}>{total - pago > 0.009 ? "Confirmar mesmo assim" : "Confirmar inscrição"}</button>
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
  id: string; tipo: TipoMensagem; titulo: string; texto: string; telefone: string;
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

type Pagamento = { id: string; valor: number; pago_em: string; documento_id: string | null; observacao: string | null; registrado_por: string };

/** Reduz fotos/prints grandes para caberem bem no banco (JPEG ~1600px) */
async function comprimirImagem(f: File): Promise<File> {
  if (!/^image\/(png|jpeg)$/.test(f.type) || f.size < 400 * 1024) return f;
  try {
    const bmp = await createImageBitmap(f);
    const esc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * esc);
    c.height = Math.round(bmp.height * esc);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

export function Pagamentos({ inscricaoId, total, pagamentos, podeRegistrar }: {
  inscricaoId: string; total: number; pagamentos: Pagamento[]; podeRegistrar: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lendo, setLendo] = useState(false);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()));
  const [obs, setObs] = useState("");
  const [chave, setChave] = useState(0);
  const pago = pagamentos.reduce((s, p) => s + Number(p.valor), 0);
  const pct = total > 0 ? Math.min(100, Math.round((pago / total) * 100)) : 0;
  const falta = Math.max(0, total - pago);

  const escolher = async (f: File | null) => {
    setMsg(null);
    if (!f) { setArquivo(null); return; }
    const pronto = await comprimirImagem(f);
    setArquivo(pronto);
    if (f.type === "application/pdf") {
      setLendo(true);
      const fd = new FormData();
      fd.set("arquivo", pronto);
      const r = await lerValorComprovante(fd).catch(() => ({ valor: null, data: null }));
      setLendo(false);
      if (r.valor) setValor(r.valor.toFixed(2).replace(".", ","));
      if (r.data) setData(r.data);
      setMsg(r.valor
        ? { ok: true, mensagem: `Lemos ${formatarReais(r.valor)} no comprovante. Confira antes de registrar.` }
        : { ok: false, mensagem: "Não deu para ler o valor deste PDF. Digite o valor." });
    }
  };

  const registrar = () => iniciar(async () => {
    const fd = new FormData();
    fd.set("id", inscricaoId);
    fd.set("valor", valor);
    fd.set("data", data);
    fd.set("observacao", obs);
    if (arquivo) fd.set("arquivo", arquivo);
    const r = await registrarPagamento(fd);
    setMsg(r);
    if (r.ok) { setValor(""); setObs(""); setArquivo(null); setChave((k) => k + 1); router.refresh(); }
  });

  return (
    <section className="cartao space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Pagamentos</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${pct >= 100 ? "bg-emerald-100 text-emerald-800" : pago > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
          {pct}% pago
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm text-slate-700">
        Pago <b>{formatarReais(pago)}</b> de {formatarReais(total)}{falta > 0.009 ? <> · falta <b>{formatarReais(falta)}</b></> : null}
      </p>
      {pagamentos.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {pagamentos.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-2 py-2">
              <span>
                <b>{formatarReais(Number(p.valor))}</b> · {p.pago_em.split("-").reverse().join("/")}
                {p.documento_id && <> · <a className="text-mata-700 hover:underline" href={`/api/gestao/documento/${p.documento_id}`} target="_blank">comprovante</a></>}
                {p.observacao && <span className="block text-xs text-slate-500">{p.observacao}</span>}
                <span className="block text-xs text-slate-400">{p.registrado_por}</span>
              </span>
              {podeRegistrar && (
                <button className="text-xs text-rose-700 hover:underline" disabled={pendente}
                  onClick={() => iniciar(async () => { setMsg(await removerPagamento(p.id)); router.refresh(); })}>remover</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeRegistrar && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
          <p className="text-sm font-medium">Registrar pagamento</p>
          <label className="block text-sm">
            <span className="rotulo">Comprovante (PDF, JPG ou PNG)</span>
            <input key={chave} type="file" accept="application/pdf,image/png,image/jpeg" className="text-sm"
              onChange={(e) => escolher(e.target.files?.[0] ?? null)} />
          </label>
          {lendo && <p className="text-xs text-slate-500">Lendo o valor do comprovante…</p>}
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="rotulo">Valor pago (R$)</span>
              <input className="campo" inputMode="decimal" placeholder={falta > 0 ? falta.toFixed(2).replace(".", ",") : "0,00"}
                value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
            <label className="block text-sm">
              <span className="rotulo">Data</span>
              <input className="campo" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </label>
          </div>
          <input className="campo text-sm" placeholder="Observação (opcional, ex.: 1ª parcela)" value={obs} onChange={(e) => setObs(e.target.value)} />
          <button className="btn-primario" disabled={pendente || lendo || !valor} onClick={registrar}>Registrar pagamento</button>
        </div>
      )}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </section>
  );
}

export function AnexarAutorizacao({ id }: { id: string }) {
  const router = useRouter();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const [chave, setChave] = useState(0);
  return (
    <details className="rounded-xl border border-slate-200 p-3 text-sm">
      <summary className="cursor-pointer font-medium text-mata-700">Anexar autorização de viagem recebida por WhatsApp/e-mail</summary>
      <div className="mt-2 space-y-2">
        <label className="btn-secundario inline-flex cursor-pointer">
          1. Escolher PDF
          <input key={chave} type="file" accept="application/pdf" className="hidden" onChange={(e) => { setArquivo(e.target.files?.[0] ?? null); setMsg(null); }} />
        </label>
        <p className="text-xs text-slate-600">{arquivo ? <>Selecionado: <b>{arquivo.name}</b></> : "Nenhum arquivo escolhido ainda."}</p>
        <button className="btn-primario" disabled={pendente || !arquivo} onClick={() => iniciar(async () => {
          const fd = new FormData();
          fd.set("id", id);
          fd.set("arquivo", arquivo!);
          const r = await anexarAutorizacaoGestao(fd);
          setMsg(r);
          if (r.ok) { setArquivo(null); setChave((k) => k + 1); router.refresh(); }
        })}>{pendente ? "Enviando…" : "2. Anexar PDF"}</button>
        {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
      </div>
    </details>
  );
}
