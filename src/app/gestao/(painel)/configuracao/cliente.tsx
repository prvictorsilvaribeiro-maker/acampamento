"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apagarDadosSaude, criarOrganizador, desativarOrganizador, salvarConfiguracao } from "@/app/gestao/actions";
import type { Configuracao } from "@/lib/tipos";
import { Aviso } from "@/components/ui";

type Msg = { ok: boolean; mensagem: string } | null;

function C({ rotulo, nome, valor, tipo = "text", dica }: { rotulo: string; nome: string; valor: string | number; tipo?: string; dica?: string }) {
  return (
    <label className="block text-sm">
      <span className="rotulo">{rotulo}</span>
      <input name={nome} type={tipo} step={tipo === "number" ? "0.01" : undefined} defaultValue={valor} className="campo py-2" />
      {dica && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
    </label>
  );
}

export function FormConfig({ cfg }: { cfg: Configuracao }) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  const lotes = [...cfg.lotes, ...Array(Math.max(0, 4 - cfg.lotes.length)).fill({ ate: "", valor: "" })].slice(0, 4);
  return (
    <form className="cartao space-y-5" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      iniciar(async () => { const r = await salvarConfiguracao(fd); setMsg(r); if (r.ok) router.refresh(); });
    }}>
      <h2 className="text-lg font-bold">Evento</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <C rotulo="Nome do evento" nome="nome_evento" valor={cfg.nome_evento} />
        <C rotulo="Local" nome="local_evento" valor={cfg.local_evento} />
        <C rotulo="Início" nome="data_inicio" tipo="date" valor={cfg.data_inicio} />
        <C rotulo="Fim" nome="data_fim" tipo="date" valor={cfg.data_fim} />
        <C rotulo="Vagas" nome="vagas" tipo="number" valor={cfg.vagas} />
        <C rotulo="Ônibus ida e volta (R$)" nome="valor_onibus" tipo="number" valor={cfg.valor_onibus} />
        <C rotulo="Prazo de pagamento (dias após o envio da cobrança)" nome="prazo_pagamento_dias" tipo="number" valor={cfg.prazo_pagamento_dias}
          dica="Ex.: 5 → cobrança enviada em 16/12 vence em 21/12" />
        <C rotulo="E-mail de contato" nome="email_contato" valor={cfg.email_contato} />
      </div>
      <C rotulo="Link do grupo do WhatsApp (confirmados)" nome="link_grupo_whatsapp" valor={cfg.link_grupo_whatsapp}
        dica="Vai na mensagem de confirmação e aparece para o inscrito confirmado. Deixe vazio para não enviar." />

      <h3 className="font-semibold">Janelas de inscrição</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        {[1, 2, 3].map((g) => {
          const j = cfg.janelas_grupos.find((x) => x.grupo === g);
          return (
            <div key={g} className="space-y-2 rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-semibold">Grupo {g}</p>
              <C rotulo="Abre em" nome={`g${g}_abertura`} tipo="date" valor={j?.abertura ?? ""} />
              <C rotulo="Fecha em" nome={`g${g}_fechamento`} tipo="date" valor={j?.fechamento ?? ""} />
            </div>
          );
        })}
      </div>

      <h3 className="font-semibold">Lotes (preço pela data de envio da inscrição)</h3>
      <div className="grid gap-3 sm:grid-cols-4">
        {lotes.map((l, k) => (
          <div key={k} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <p className="text-sm font-semibold">Lote {k + 1}</p>
            <C rotulo="Até o dia" nome={`l${k + 1}_ate`} tipo="date" valor={l.ate} />
            <C rotulo="Valor (R$)" nome={`l${k + 1}_valor`} tipo="number" valor={l.valor} />
          </div>
        ))}
      </div>

      <label className="block text-sm">
        <span className="rotulo">Regras do acampamento (aparecem para aceite e no PDF)</span>
        <textarea name="regras_texto" defaultValue={cfg.regras_texto} className="campo h-56 font-mono text-sm" />
      </label>

      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
      <button className="btn-primario" disabled={pendente}>{pendente ? "Salvando…" : "Salvar configuração"}</button>
    </form>
  );
}

export function FormOrganizador() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form ref={form} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:items-end" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      iniciar(async () => { const r = await criarOrganizador(fd); setMsg(r); if (r.ok) { form.current?.reset(); router.refresh(); } });
    }}>
      <label className="text-xs"><span className="rotulo">Nome</span><input name="nome" className="campo py-2 text-sm" /></label>
      <label className="text-xs"><span className="rotulo">E-mail</span><input name="email" type="email" className="campo py-2 text-sm" /></label>
      <label className="text-xs"><span className="rotulo">Senha inicial</span><input name="senha" type="password" minLength={8} className="campo py-2 text-sm" /></label>
      <label className="text-xs"><span className="rotulo">Papel</span>
        <select name="papel" className="campo py-2 text-sm"><option value="organizador">Organizador</option><option value="admin">Administrador</option></select>
      </label>
      <button className="btn-primario py-2" disabled={pendente}>Adicionar</button>
      {msg && <div className="sm:col-span-5"><Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso></div>}
    </form>
  );
}

export function BotaoDesativar({ id }: { id: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <button className="text-xs text-rose-700 hover:underline" disabled={pendente}
      onClick={() => iniciar(async () => { await desativarOrganizador(id); router.refresh(); })}>
      Remover acesso
    </button>
  );
}

export function BotaoApagarSaude() {
  const [confirmar, setConfirmar] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="space-y-2">
      {!confirmar ? (
        <button className="btn-secundario text-rose-700" onClick={() => setConfirmar(true)}>Apagar dados de saúde e autorizações</button>
      ) : (
        <div className="flex gap-2">
          <button className="btn-perigo" disabled={pendente} onClick={() => iniciar(async () => setMsg(await apagarDadosSaude()))}>Confirmo, apagar</button>
          <button className="btn-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
        </div>
      )}
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.mensagem}</Aviso>}
    </div>
  );
}
