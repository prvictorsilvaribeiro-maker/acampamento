import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { inscricaoComAcesso } from "@/lib/acesso";
import {
  emailMascarado, formatarData, formatarDataHora, formatarReais, nomeMascarado, prazoPagamento,
  precisaAutorizacaoViagem, precisaDocumentoComFoto, valorTotal,
} from "@/lib/regras";
import { STATUS_COR, STATUS_LABEL, TRANSPORTE_LABEL, type Documento, type Status } from "@/lib/tipos";
import { Aviso, AvisoDocFoto } from "@/components/ui";
import { UploadViagem } from "@/components/upload-viagem";
import { FluxoViagem } from "@/components/fluxo-viagem";
import { PedirLink } from "./cliente";

const ORDEM: Status[] = ["iniciada", "aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento", "confirmada"];

function Linha({ status, precisaDoc, atual }: { status: Status; precisaDoc: boolean; atual: Status }) {
  const etapas = ORDEM.filter((s) => s !== "aguardando_documentacao" || precisaDoc);
  const idx = etapas.indexOf(atual);
  return (
    <ol className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
      {etapas.map((s, k) => {
        const feito = idx > k || atual === "confirmada";
        const agora = s === status && atual !== "confirmada";
        return (
          <li key={s} className={`rounded-xl border px-3 py-2 text-sm ${agora ? "border-mata-600 bg-mata-50 font-semibold text-mata-800" : feito ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500"}`}>
            <span className="mr-1">{feito ? "✓" : `${k + 1}.`}</span>
            {STATUS_LABEL[s]}
          </li>
        );
      })}
    </ol>
  );
}

export default async function PaginaInscrito(props: PageProps<"/inscritos/[numero]">) {
  const { numero: n } = await props.params;
  const numero = Number(n);
  if (!numero) notFound();
  const cfg = await getConfig();
  const i = await inscricaoComAcesso(numero);

  if (!i) {
    const [pub] = await db()<{ nome: string | null; status: Status; email: string }[]>`
      select nome, status, email from inscricoes where numero = ${numero}`;
    if (!pub) notFound();
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="cartao space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Inscrição nº {numero} · {nomeMascarado(pub.nome)}</h2>
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COR[pub.status]}`}>{STATUS_LABEL[pub.status]}</span>
          </div>
          <Aviso>
            Para ver os detalhes ou continuar esta inscrição, enviamos um link de acesso para o e-mail cadastrado ({emailMascarado(pub.email)}).
          </Aviso>
          <PedirLink numero={numero} />
        </div>
      </div>
    );
  }

  const docs = await db()<Documento[]>`
    select id, tipo, nome_arquivo, status, observacao, criado_em from documentos where inscricao_id = ${i.id} order by criado_em desc`;
  const precisaDoc = precisaAutorizacaoViagem(i, cfg);
  const total = valorTotal(i);
  const prazo = prazoPagamento(i, cfg, true);
  const viagemDocs = docs.filter((d) => d.tipo === "autorizacao_viagem");

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="cartao space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-slate-500">Inscrição nº {i.numero}</p>
            <h2 className="text-xl font-bold">{i.nome ?? "Inscrição em andamento"}</h2>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COR[i.status]}`}>{STATUS_LABEL[i.status]}</span>
        </div>
        {!["rejeitada", "cancelada", "lista_espera"].includes(i.status) && <Linha status={i.status} atual={i.status} precisaDoc={precisaDoc} />}

        {i.status === "iniciada" && (
          <div className="space-y-2">
            <p className="text-slate-700">O formulário ainda não foi enviado. Continue de onde parou.</p>
            <Link className="btn-primario" href={`/inscricao?n=${i.numero}`}>Continuar inscrição</Link>
          </div>
        )}

        {i.status === "aguardando_documentacao" && (
          <div className="space-y-3">
            <Aviso tipo="atencao">Falta a autorização de viagem assinada pelo responsável no gov.br (menor de 16 anos no ônibus).</Aviso>
            <FluxoViagem numero={i.numero} inicial={i.viagem ?? {}} parentesco={i.resp_parentesco ?? ""} />
          </div>
        )}

        {i.status === "aguardando_aprovacao" && (
          <Aviso>A organização está analisando a inscrição. Depois da aprovação, ela fala com você pelo WhatsApp para o pagamento.</Aviso>
        )}

        {i.status === "lista_espera" && (
          <div className="space-y-3">
            <Aviso tipo="atencao">
              <b>Lista de espera.</b> As vagas estão preenchidas no momento. Se abrir uma vaga, a organização entra em contato pelo WhatsApp.
              As vagas são liberadas conforme a organização dos quartos, não pela ordem de inscrição. Não faça nenhum pagamento antes de ser chamado.
            </Aviso>
            {precisaDoc && !docs.some((d) => d.tipo === "autorizacao_viagem" && d.status !== "recusado") && (
              <details className="rounded-xl border border-slate-200 p-4">
                <summary className="cursor-pointer text-sm font-semibold">Adiantar a autorização de viagem (opcional)</summary>
                <div className="mt-3">
                  <FluxoViagem numero={i.numero} inicial={i.viagem ?? {}} parentesco={i.resp_parentesco ?? ""} />
                </div>
              </details>
            )}
          </div>
        )}

        {i.status === "aguardando_pagamento" && (
          <div className="space-y-3">
            <Aviso tipo="ok">
              Inscrição aprovada! A organização vai enviar os dados de pagamento pelo WhatsApp
              {prazo ? <> (prazo: <b>{formatarData(prazo)}</b>)</> : null}.
            </Aviso>
            <div className="space-y-1 text-sm">
              <p>Inscrição (lote {i.lote}): <b>{formatarReais(i.valor_inscricao)}</b></p>
              {!!i.valor_onibus && <p>Ônibus: <b>{formatarReais(i.valor_onibus)}</b></p>}
              {!!i.valor_ajuste && <p>Ajuste: <b>{formatarReais(i.valor_ajuste)}</b></p>}
              <p className="text-lg">Total: <b>{formatarReais(total)}</b></p>
            </div>
          </div>
        )}

        {i.status === "confirmada" && (
          <div className="space-y-2">
            <Aviso tipo="ok">Inscrição confirmada! Nos vemos no {cfg.local_evento} em {formatarData(cfg.data_inicio)}.</Aviso>
            <div className="flex flex-wrap gap-2">
              <a className="btn-primario" href={`/api/inscricao/${i.numero}/pdf/recibo`} target="_blank">Comprovante de inscrição (PDF)</a>
              {cfg.link_grupo_whatsapp && (
                <a className="btn-secundario" href={cfg.link_grupo_whatsapp} target="_blank" rel="noopener noreferrer">Entrar no grupo do WhatsApp</a>
              )}
            </div>
          </div>
        )}

        {precisaDocumentoComFoto(i, cfg) && !["rejeitada", "cancelada", "iniciada"].includes(i.status) && (
          <AvisoDocFoto />
        )}

        {i.status === "rejeitada" && (
          <Aviso tipo="erro">
            {i.motivo_rejeicao ? <span className="whitespace-pre-line">{i.motivo_rejeicao}</span> : "A inscrição não foi aprovada."}
            <span className="mt-2 block">Dúvidas: {cfg.email_contato}.</span>
          </Aviso>
        )}
        {i.status === "cancelada" && <Aviso>Esta inscrição foi cancelada. Dúvidas: {cfg.email_contato}.</Aviso>}
      </div>

      {i.status !== "iniciada" && (
        <div className="cartao space-y-3">
          <h3 className="font-semibold">Documentos</h3>
          <div className="flex flex-wrap gap-2">
            <a className="btn-secundario" href={`/api/inscricao/${i.numero}/pdf/autorizacao`} target="_blank">Termo de autorização</a>
            <a className="btn-secundario" href={`/api/inscricao/${i.numero}/pdf/ficha`} target="_blank">Ficha de saúde</a>
            {precisaDoc && <a className="btn-secundario" href={`/api/inscricao/${i.numero}/pdf/viagem`} target="_blank">Termo de viagem (para assinar)</a>}
          </div>
          {viagemDocs.length > 0 && (
            <ul className="text-sm text-slate-600">
              {viagemDocs.map((d) => (
                <li key={d.id}>
                  Autorização de viagem enviada em {formatarDataHora(d.criado_em)} ·{" "}
                  {d.status === "aprovado" ? "conferida ✓" : d.status === "recusado" ? `recusada${d.observacao ? `: ${d.observacao}` : ""}` : "em conferência"}
                </li>
              ))}
            </ul>
          )}
          {precisaDoc && i.status === "aguardando_aprovacao" && viagemDocs[0]?.status === "recusado" && <UploadViagem numero={i.numero} />}
        </div>
      )}

      {i.status !== "iniciada" && (
        <div className="cartao text-sm">
          <h3 className="mb-2 font-semibold">Resumo</h3>
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <div><dt className="inline text-slate-500">Grupo: </dt><dd className="inline">{i.grupo}</dd></div>
            <div><dt className="inline text-slate-500">Faixa: </dt><dd className="inline">{i.faixa}</dd></div>
            <div><dt className="inline text-slate-500">Transporte: </dt><dd className="inline">{i.transporte ? TRANSPORTE_LABEL[i.transporte] : "—"}</dd></div>
            <div><dt className="inline text-slate-500">Enviada em: </dt><dd className="inline">{formatarDataHora(i.enviada_em)}</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
