// Mensagens prontas para a organização enviar pelo WhatsApp (o app não cobra nem processa pagamento).
import type { Configuracao, Inscricao } from "./tipos";
import {
  LEMBRETE_DOC_FOTO, apenasDigitos, ehMenor, formatarData, formatarReais, prazoPagamento, precisaDocumentoComFoto, valorTotal,
} from "./regras";

export type TipoMensagem = "cobranca" | "confirmacao" | "espera";

/** Para menores, a conversa é com o responsável; para maiores, com o próprio acampante */
export function contatoWhatsApp(i: Inscricao, cfg: Configuracao) {
  const menor = ehMenor(i, cfg);
  const tel = apenasDigitos((menor ? i.resp_telefone : i.telefone) ?? "");
  const nome = ((menor ? i.resp_nome : i.nome) ?? "").split(" ")[0];
  return { telefone: tel ? `55${tel}` : "", nome, menor };
}

export function mensagemWhatsApp(tipo: TipoMensagem, i: Inscricao, cfg: Configuracao, urlBase: string, codigoComprovante = "") {
  const { nome, menor } = contatoWhatsApp(i, cfg);
  const quem = menor ? `de ${i.nome}` : "";
  const link = `${urlBase}/inscritos/${i.numero}`;
  const linhas: string[] = [`Olá, ${nome}!`, ""];
  if (tipo === "espera") {
    linhas.push(
      `Recebemos a inscrição nº ${i.numero} ${quem} no ${cfg.nome_evento}.`.replace(/\s+/g, " "),
      "",
      "As vagas estão preenchidas no momento, então a inscrição entrou na lista de espera. Se abrir uma vaga, a gente te chama por aqui.",
      "",
      "Não é preciso fazer nenhum pagamento agora.",
      "",
      `Acompanhe a inscrição: ${link}`,
    );
  } else if (tipo === "cobranca") {
    const prazo = prazoPagamento(i, cfg);
    linhas.push(
      `A inscrição nº ${i.numero} ${quem} no ${cfg.nome_evento} foi aprovada.`.replace(/\s+/g, " "),
      "",
      `Valor total: ${formatarReais(valorTotal(i))}` +
        (i.valor_onibus ? ` (inscrição ${formatarReais(i.valor_inscricao)} + ônibus ${formatarReais(i.valor_onibus)}${i.valor_ajuste ? ` + ajuste ${formatarReais(i.valor_ajuste)}` : ""})` : ""),
      prazo ? `Prazo para pagamento: ${formatarData(prazo)}` : "",
      "",
      "Vou te enviar os dados do PIX logo abaixo. Depois de pagar, mande o comprovante aqui mesmo.",
      "",
      `Acompanhe a inscrição: ${link}`,
    );
  } else {
    linhas.push(
      `Pagamento recebido! A inscrição nº ${i.numero} ${quem} no ${cfg.nome_evento} está confirmada.`.replace(/\s+/g, " "),
      "",
      `Saída: ${formatarData(cfg.data_inicio)} · Retorno: ${formatarData(cfg.data_fim)} · Local: ${cfg.local_evento}`,
      precisaDocumentoComFoto(i, cfg) ? LEMBRETE_DOC_FOTO : "",
      "",
      `Comprovante de inscrição: ${urlBase}/api/comprovante/${i.numero}?c=${codigoComprovante}`,
      "",
      cfg.link_grupo_whatsapp
        ? `${menor ? `Grupo do WhatsApp do acampamento (repasse para ${i.nome?.split(" ")[0]} entrar)` : "Entre no grupo do WhatsApp do acampamento"}: ${cfg.link_grupo_whatsapp}`
        : "",
      "",
      `Acompanhe pelo app, aba Inscritos, com o número ${i.numero}: ${link}`,
    );
  }
  return linhas.filter((l, k, a) => !(l === "" && a[k - 1] === "")).join("\n").trim();
}
