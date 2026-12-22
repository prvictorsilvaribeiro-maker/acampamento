// Mensagens prontas para a organização enviar pelo WhatsApp (o app não cobra nem processa pagamento).
// O texto vem dos modelos editáveis em Gestão → Mensagens (src/lib/mensagens.ts).
import type { Configuracao, Inscricao } from "./tipos";
import {
  LEMBRETE_DOC_FOTO, apenasDigitos, ehMenor, formatarData, formatarReais, prazoPagamento, precisaDocumentoComFoto, valorTotal,
} from "./regras";
import { modeloDe, preencherModelo } from "./mensagens";

export type TipoMensagem = "cobranca" | "lembrete" | "confirmacao" | "espera" | "alocacao";

/** Coluna que guarda quando cada mensagem foi enviada */
export const COLUNA_ENVIO: Record<TipoMensagem, string> = {
  cobranca: "whatsapp_cobranca_em",
  lembrete: "whatsapp_lembrete_em",
  alocacao: "whatsapp_alocacao_em",
  confirmacao: "whatsapp_confirmacao_em",
  espera: "whatsapp_espera_em",
};

/** Para menores, a conversa é com o responsável; para maiores, com o próprio acampante */
export function contatoWhatsApp(i: Inscricao, cfg: Configuracao) {
  const menor = ehMenor(i, cfg);
  const tel = apenasDigitos((menor ? i.resp_telefone : i.telefone) ?? "");
  const nome = ((menor ? i.resp_nome : i.nome) ?? "").split(" ")[0];
  return { telefone: tel ? `55${tel}` : "", nome, menor };
}

/** E-mails da inscrição (acampante e responsável, sem repetir) */
export function emailsInscricao(i: Pick<Inscricao, "email" | "resp_email">) {
  return [i.email, i.resp_email].filter((e, k, a): e is string => !!e && a.indexOf(e) === k);
}

export function variaveisMensagem(i: Inscricao, cfg: Configuracao, urlBase: string, codigoComprovante = ""): Record<string, string> {
  const { nome, menor } = contatoWhatsApp(i, cfg);
  const prazo = prazoPagamento(i, cfg);
  return {
    nome,
    acampante: i.nome ?? "",
    inscricao: menor && i.nome ? `nº ${i.numero} de ${i.nome}` : `nº ${i.numero}`,
    numero: String(i.numero),
    evento: cfg.nome_evento,
    valor_total: formatarReais(valorTotal(i)),
    detalhe_valor: i.valor_onibus
      ? `(inscrição ${formatarReais(i.valor_inscricao)} + ônibus ${formatarReais(i.valor_onibus)}${i.valor_ajuste ? ` + ajuste ${formatarReais(i.valor_ajuste)}` : ""})`
      : "",
    prazo: prazo ? formatarData(prazo) : "",
    data_saida: formatarData(cfg.data_inicio),
    data_retorno: formatarData(cfg.data_fim),
    local: cfg.local_evento,
    lembrete_documento: precisaDocumentoComFoto(i, cfg) ? LEMBRETE_DOC_FOTO : "",
    link_comprovante: `${urlBase}/api/comprovante/${i.numero}?c=${codigoComprovante}`,
    link_grupo: cfg.link_grupo_whatsapp ?? "",
    repasse: menor && i.nome ? ` (repasse para ${i.nome.split(" ")[0]} entrar)` : "",
    link_inscricao: `${urlBase}/inscritos/${i.numero}`,
    email_contato: cfg.email_contato,
  };
}

export function mensagemWhatsApp(tipo: TipoMensagem, i: Inscricao, cfg: Configuracao, urlBase: string, codigoComprovante = "") {
  return preencherModelo(modeloDe(tipo, cfg.mensagens), variaveisMensagem(i, cfg, urlBase, codigoComprovante));
}
