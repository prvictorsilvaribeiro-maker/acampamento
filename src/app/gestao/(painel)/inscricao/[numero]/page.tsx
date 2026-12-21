import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import {
  ehMenor, formatarCpf, formatarData, formatarDataHora, formatarReais, formatarTelefone, idadeNoAcampamento,
  precisaAutorizacaoViagem, valorTotal,
  rotuloAjuste,
} from "@/lib/regras";
import {
  FAIXA_LABEL, STATUS_COR, STATUS_LABEL, TRANSPORTE_LABEL, VINCULOS_GRUPO2, type Documento, type Inscricao, type Quarto,
} from "@/lib/tipos";
import { Acoes, AnexarAutorizacao, AvaliarDocumento, MensagemWhatsApp, Observacao, Pagamentos, SeletorQuarto } from "./acoes";
import { contatoWhatsApp, emailsInscricao, mensagemWhatsApp } from "@/lib/whatsapp";
import { modeloDe } from "@/lib/mensagens";
import { urlBase } from "@/lib/acesso";
import { codigoComprovante } from "@/lib/codigo";

function Item({ r, v }: { r: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-2 py-1 text-sm">
      <dt className="text-slate-500">{r}</dt>
      <dd className="font-medium text-slate-800">{v || "—"}</dd>
    </div>
  );
}

export default async function DetalheGestao(props: PageProps<"/gestao/inscricao/[numero]">) {
  const { numero } = await props.params;
  const sql = db();
  const [i] = await sql<Inscricao[]>`select * from inscricoes where numero = ${Number(numero)}`;
  if (!i) notFound();
  const cfg = await getConfig();
  const docs = await sql<Documento[]>`
    select id, tipo, nome_arquivo, mime, tamanho, enviado_por, status, observacao, criado_em
    from documentos where inscricao_id = ${i.id} order by criado_em desc`;
  const pagamentos = await sql<{ id: string; valor: number; pago_em: string; documento_id: string | null; observacao: string | null; registrado_por: string }[]>`
    select id, valor, pago_em, documento_id, observacao, registrado_por from pagamentos
    where inscricao_id = ${i.id} order by pago_em, criado_em`.catch(() => []);
  const pago = pagamentos.reduce((s, p) => s + Number(p.valor), 0);
  const historico = await sql<{ autor: string; acao: string; detalhe: string | null; criado_em: string }[]>`
    select autor, acao, detalhe, criado_em from historico where inscricao_id = ${i.id} order by criado_em desc limit 50`;
  const quartos = await sql<(Quarto & { ocupacao: number })[]>`
    select q.*, (select count(*)::int from inscricoes x where x.quarto_id = q.id) ocupacao from quartos q order by q.nome`;
  const s = i.saude ?? {};
  const menor = ehMenor(i, cfg);
  const idade = idadeNoAcampamento(i.data_nascimento, cfg);
  const base = await urlBase();
  const zap = contatoWhatsApp(i, cfg);

  return (
    <div className="space-y-4">
      <Link href="/gestao" className="text-sm text-mata-700 hover:underline">← Voltar para a lista</Link>
      <div className="cartao flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Inscrição nº {i.numero} · enviada {formatarDataHora(i.enviada_em) || "—"}</p>
          <h2 className="text-2xl font-bold">{i.nome ?? i.email}</h2>
          <p className="text-sm text-slate-600">
            {idade ?? "?"} anos no acampamento · {i.faixa ? FAIXA_LABEL[i.faixa] : "—"} · Grupo {i.grupo ?? "—"}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COR[i.status]}`}>{STATUS_LABEL[i.status]}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section className="cartao">
            <h3 className="mb-2 font-semibold">Acampante</h3>
            <dl>
              <Item r="CPF" v={formatarCpf(i.cpf)} />
              <Item r="Nascimento" v={formatarData(i.data_nascimento)} />
              <Item r="Sexo" v={i.sexo === "F" ? "Feminino" : i.sexo === "M" ? "Masculino" : ""} />
              <Item r="WhatsApp" v={formatarTelefone(i.telefone)} />
              <Item r="E-mail" v={i.email} />
              <Item r="Visitante" v={i.visitante ? `Sim — convidado por ${i.convidado_por}` : i.visitante === false ? "Não" : ""} />
              {i.grupo === 2 && <Item r="Vínculo (G2)" v={`${VINCULOS_GRUPO2[i.vinculo_grupo2 ?? ""] ?? ""}${i.vinculo_nome ? ` — ${i.vinculo_nome}` : ""}`} />}
              <Item r="Transporte" v={i.transporte ? TRANSPORTE_LABEL[i.transporte] : ""} />
              {i.faixa === "UMP" && <Item r="Gincanas" v={i.gincana ? "Sim" : "Não"} />}
            </dl>
          </section>

          <section className="cartao">
            <h3 className="mb-2 font-semibold">{menor ? "Responsável legal" : "Contato de emergência"}</h3>
            <dl>
              {menor ? (
                <>
                  <Item r="Nome" v={`${i.resp_nome ?? ""} (${i.resp_parentesco ?? ""})`} />
                  <Item r="CPF" v={formatarCpf(i.resp_cpf)} />
                  <Item r="Telefone" v={formatarTelefone(i.resp_telefone)} />
                  <Item r="E-mail" v={i.resp_email} />
                </>
              ) : (
                <>
                  <Item r="Nome" v={i.emergencia_nome} />
                  <Item r="Telefone" v={formatarTelefone(i.emergencia_telefone)} />
                </>
              )}
            </dl>
          </section>

          <section className="cartao">
            <h3 className="mb-2 font-semibold">Saúde</h3>
            <dl>
              <Item r="Plano de saúde" v={s.plano_saude ? `${s.plano_nome ?? ""} ${s.plano_carteirinha ?? ""}` : "Não"} />
              <Item r="Alergias" v={s.tem_alergia ? <span className="text-rose-700">{s.alergias_tipos?.join(", ")} — {s.alergias_descricao}</span> : "Nenhuma"} />
              <Item r="Medicações" v={s.usa_medicacao ? s.medicacoes?.map((m) => `${m.nome} ${m.dose} ${m.horario}`).join("; ") : "Nenhuma"} />
              <Item r="Condições" v={[...(s.condicoes ?? []).filter((c) => c !== "Outra"), s.condicoes_outras].filter(Boolean).join(", ") || "Nenhuma"} />
              <Item r="Alimentação" v={[...(s.restricoes_alimentares ?? []).filter((c) => c !== "Outra"), s.restricoes_outras].filter(Boolean).join(", ") || "Sem restrição"} />
              <Item r="Atividade física" v={s.restricao_atividade ? <span className="text-rose-700">Restrição: {s.restricao_atividade_descricao}</span> : s.restricao_atividade === false ? "Sem restrição" : ""} />
              <Item r="Medicação comum" v={s.autoriza_medicacao_comum ? "Autorizada" : s.autoriza_medicacao_comum === false ? "NÃO autorizada" : ""} />
              {s.observacoes && <Item r="Observações" v={s.observacoes} />}
            </dl>
          </section>

          <section className="cartao space-y-3">
            <h3 className="font-semibold">Documentos</h3>
            {i.enviada_em && (
              <div className="flex flex-wrap gap-2">
                <a className="btn-secundario" target="_blank" href={`/api/inscricao/${i.numero}/pdf/autorizacao`}>Termo de autorização</a>
                <a className="btn-secundario" target="_blank" href={`/api/inscricao/${i.numero}/pdf/ficha`}>Ficha de saúde</a>
                {i.status === "confirmada" && <a className="btn-secundario" target="_blank" href={`/api/inscricao/${i.numero}/pdf/recibo`}>Comprovante de inscrição</a>}
                {precisaAutorizacaoViagem(i, cfg) && i.viagem?.resp_rg && (
                  <a className="btn-secundario" target="_blank" href={`/api/inscricao/${i.numero}/pdf/viagem`}>Autorização de viagem (para assinar)</a>
                )}
              </div>
            )}
            {precisaAutorizacaoViagem(i, cfg) && !docs.some((d) => d.tipo === "autorizacao_viagem") && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Menor de 16 no ônibus: autorização de viagem (gov.br) ainda não enviada.</p>
            )}
            {docs.length > 0 && (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {docs.map((d) => (
                  <li key={d.id} className="space-y-2 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <b>{d.tipo === "autorizacao_viagem" ? "Autorização de viagem" : "Comprovante de pagamento"}</b> · {d.nome_arquivo}
                        <span className="block text-xs text-slate-500">
                          {formatarDataHora(d.criado_em)} · por {d.enviado_por} · {(d.tamanho / 1024).toFixed(0)} KB
                        </span>
                      </span>
                      <span className="flex gap-2">
                        <a className="btn-secundario py-1.5" target="_blank" href={`/api/gestao/documento/${d.id}`}>Abrir</a>
                        {d.tipo === "autorizacao_viagem" && (
                          <a className="btn-secundario py-1.5" target="_blank" rel="noreferrer" href="https://validar.iti.gov.br/">Validar no ITI</a>
                        )}
                      </span>
                    </div>
                    {d.observacao && <p className="text-xs text-slate-600">{d.observacao}</p>}
                    <AvaliarDocumento id={d.id} status={d.status} />
                  </li>
                ))}
              </ul>
            )}
            {precisaAutorizacaoViagem(i, cfg) && <AnexarAutorizacao id={i.id} />}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="cartao space-y-3">
            <h3 className="font-semibold">Valores</h3>
            <dl>
              <Item r={`Inscrição (lote ${i.lote ?? "—"})`} v={formatarReais(i.valor_inscricao)} />
              <Item r="Ônibus" v={formatarReais(i.valor_onibus)} />
              {Number(i.valor_ajuste) !== 0 && <Item r={rotuloAjuste(i)} v={formatarReais(i.valor_ajuste)} />}
              <Item r="Valor final" v={<b>{formatarReais(valorTotal(i))}</b>} />
              {i.pagamento_confirmado_em && <Item r="Confirmada em" v={`${formatarDataHora(i.pagamento_confirmado_em)} (${i.pagamento_confirmado_por})`} />}
            </dl>
          </section>
          {["aguardando_pagamento", "confirmada"].includes(i.status) && (
            <Pagamentos inscricaoId={i.id} total={valorTotal(i)} pagamentos={pagamentos} podeRegistrar />
          )}
          <Acoes id={i.id} status={i.status} ajuste={i.valor_ajuste} textoRejeicao={modeloDe("rejeicao", cfg.mensagens)}
            pago={pago} total={valorTotal(i)} valorInscricao={Number(i.valor_inscricao ?? 0)} valorOnibus={Number(i.valor_onibus ?? 0)} />
          {i.status === "lista_espera" && (
            <MensagemWhatsApp id={i.id} tipo="espera" titulo="Aviso de lista de espera" telefone={zap.telefone} emails={emailsInscricao(i)}
              enviadaEm={i.whatsapp_espera_em} texto={mensagemWhatsApp("espera", i, cfg, base)} />
          )}
          {i.status === "aguardando_pagamento" && (
            <MensagemWhatsApp key={`c-${i.valor_ajuste}`} id={i.id} tipo="cobranca" titulo="Mensagem de cobrança" telefone={zap.telefone} emails={emailsInscricao(i)}
              enviadaEm={i.whatsapp_cobranca_em} texto={mensagemWhatsApp("cobranca", i, cfg, base)} />
          )}
          {i.status === "aguardando_pagamento" && (
            <MensagemWhatsApp id={i.id} tipo="lembrete" titulo="Último lembrete de pagamento" telefone={zap.telefone} emails={emailsInscricao(i)}
              enviadaEm={i.whatsapp_lembrete_em ?? null} texto={mensagemWhatsApp("lembrete", i, cfg, base)} />
          )}
          {i.status === "confirmada" && (
            <MensagemWhatsApp id={i.id} tipo="confirmacao" titulo="Mensagem de confirmação" telefone={zap.telefone} emails={emailsInscricao(i)}
              enviadaEm={i.whatsapp_confirmacao_em} texto={mensagemWhatsApp("confirmacao", i, cfg, base, codigoComprovante(i.numero))} />
          )}
          <section className="cartao space-y-2">
            <h3 className="font-semibold">Quarto</h3>
            <SeletorQuarto inscricaoId={i.id} atual={i.quarto_id} sexo={i.sexo} quartos={quartos} />
          </section>
          <section className="cartao space-y-2">
            <h3 className="font-semibold">Observação interna</h3>
            <Observacao id={i.id} texto={i.observacoes_gestao ?? ""} />
          </section>
          <section className="cartao">
            <h3 className="mb-2 font-semibold">Histórico</h3>
            <ul className="space-y-2 text-xs">
              {historico.map((h, k) => (
                <li key={k}>
                  <span className="text-slate-500">{formatarDataHora(h.criado_em)}</span> · <b>{h.acao}</b>
                  {h.detalhe && <span className="text-slate-600"> — {h.detalhe}</span>}
                  <span className="block text-slate-400">{h.autor}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
