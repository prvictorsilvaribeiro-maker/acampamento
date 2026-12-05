import "server-only";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import type { Aceite, Configuracao, Inscricao } from "./tipos";
import { FAIXA_LABEL, TRANSPORTE_LABEL } from "./tipos";
import {
  cpfMascarado, ehMenor, formatarCpf, formatarData, formatarDataHora, formatarReais,
  formatarTelefone, idadeNoAcampamento, valorTotal, precisaDocumentoComFoto, LEMBRETE_DOC_FOTO_TEXTO,
} from "./regras";
import { VERSAO_TERMOS, textoAutorizacao, textoDeclaracaoFicha } from "./termos";

const A4: [number, number] = [595.28, 841.89];
const M = 56; // margem
const VERDE = rgb(0.08, 0.33, 0.18);
const CINZA = rgb(0.4, 0.4, 0.4);

const PERMITIDOS_FORA_LATIN1 = "–—‘’“”•€…";
function seguro(t: string) {
  return (t ?? "")
    .replace(/\r/g, "")
    .split("")
    .map((c) => (c.charCodeAt(0) <= 255 || PERMITIDOS_FORA_LATIN1.includes(c) ? c : "?"))
    .join("");
}

class Escritor {
  page!: PDFPage;
  y = 0;
  constructor(public doc: PDFDocument, public f: PDFFont, public b: PDFFont, public rodape: string) {
    this.novaPagina();
  }
  novaPagina() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M;
    this.page.drawText(seguro(this.rodape), { x: M, y: 28, size: 8, font: this.f, color: CINZA });
  }
  garantir(altura: number) {
    if (this.y - altura < 60) this.novaPagina();
  }
  linhas(texto: string, tamanho: number, fonte: PDFFont, largura: number) {
    const out: string[] = [];
    for (const par of seguro(texto).split("\n")) {
      let atual = "";
      for (const palavra of par.split(" ")) {
        const teste = atual ? `${atual} ${palavra}` : palavra;
        if (fonte.widthOfTextAtSize(teste, tamanho) > largura && atual) {
          out.push(atual);
          atual = palavra;
        } else atual = teste;
      }
      out.push(atual);
    }
    return out;
  }
  texto(t: string, o: { tamanho?: number; negrito?: boolean; cor?: ReturnType<typeof rgb>; recuo?: number; espaco?: number } = {}) {
    const tam = o.tamanho ?? 11;
    const fonte = o.negrito ? this.b : this.f;
    const x = M + (o.recuo ?? 0);
    for (const l of this.linhas(t, tam, fonte, A4[0] - x - M)) {
      this.garantir(tam * 1.45);
      this.page.drawText(l, { x, y: this.y - tam, size: tam, font: fonte, color: o.cor ?? rgb(0.1, 0.1, 0.1) });
      this.y -= tam * 1.45;
    }
    this.y -= o.espaco ?? 6;
  }
  titulo(t: string) {
    this.garantir(40);
    this.page.drawText(seguro(t), { x: M, y: this.y - 18, size: 16, font: this.b, color: VERDE });
    this.y -= 30;
  }
  subtitulo(t: string) {
    this.garantir(30);
    this.y -= 4;
    this.page.drawText(seguro(t.toUpperCase()), { x: M, y: this.y - 10, size: 9.5, font: this.b, color: VERDE });
    this.y -= 14;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.6, color: VERDE });
    this.y -= 8;
  }
  campo(rotulo: string, valor: string) {
    const tam = 10.5;
    const larg = 150;
    const linhas = this.linhas(valor || "—", tam, this.f, A4[0] - 2 * M - larg);
    this.garantir(linhas.length * tam * 1.45);
    this.page.drawText(seguro(rotulo), { x: M, y: this.y - tam, size: tam, font: this.b, color: CINZA });
    for (const l of linhas) {
      this.page.drawText(l, { x: M + larg, y: this.y - tam, size: tam, font: this.f });
      this.y -= tam * 1.45;
    }
    this.y -= 2;
  }
  cabecalho(cfg: Pick<Configuracao, "nome_evento" | "local_evento" | "data_inicio" | "data_fim">, numero: number) {
    this.page.drawRectangle({ x: 0, y: A4[1] - 70, width: A4[0], height: 70, color: VERDE });
    this.page.drawText(seguro(cfg.nome_evento), { x: M, y: A4[1] - 34, size: 14, font: this.b, color: rgb(1, 1, 1) });
    this.page.drawText(
      seguro(`${cfg.local_evento} · ${formatarData(cfg.data_inicio)} a ${formatarData(cfg.data_fim)} · Inscrição nº ${numero}`),
      { x: M, y: A4[1] - 52, size: 9.5, font: this.f, color: rgb(0.9, 0.95, 0.9) },
    );
    this.y = A4[1] - 100;
  }
}

async function novo(rodape: string) {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  return { doc, w: new Escritor(doc, f, b, rodape) };
}

async function blocoAceite(w: Escritor, aceite: Aceite | undefined, urlConferencia: string) {
  w.subtitulo("Registro do aceite eletrônico");
  if (!aceite) {
    w.texto("Termo ainda não aceito.", { cor: CINZA });
    return;
  }
  w.campo("Aceito por", aceite.nome);
  w.campo("CPF", cpfMascarado(aceite.cpf));
  w.campo("Data e hora", `${formatarDataHora(aceite.em)} (horário de Brasília)`);
  w.campo("IP", aceite.ip);
  w.campo("Código do texto", `${aceite.hash.slice(0, 32)}…`);
  w.campo("Versão dos termos", VERSAO_TERMOS);
  w.texto(
    "Aceite registrado eletronicamente no sistema de inscrições, com identificação do declarante por nome e CPF, nos termos do art. 10, § 2º, da MP nº 2.200-2/2001. O código acima é a impressão digital (SHA-256) do texto aceito.",
    { tamanho: 8.5, cor: CINZA },
  );
  const png = await QRCode.toBuffer(urlConferencia, { margin: 0, width: 140 });
  const img = await w.doc.embedPng(png);
  w.garantir(80);
  w.page.drawImage(img, { x: A4[0] - M - 70, y: w.y - 70, width: 70, height: 70 });
  w.page.drawText("Conferir inscrição", { x: A4[0] - M - 70, y: w.y - 80, size: 7, font: w.f, color: CINZA });
  w.y -= 90;
}

type Cfg = Configuracao;

export async function pdfAutorizacao(i: Inscricao, cfg: Cfg, url: string, regras = true) {
  const { doc, w } = await novo(`Inscrição nº ${i.numero} · ${i.nome} · Termo de autorização`);
  w.cabecalho(cfg, i.numero);
  const t = textoAutorizacao(i, cfg);
  w.titulo(t.titulo);
  for (const p of t.paragrafos) w.texto(p, { espaco: 10 });
  w.texto(`Brasília/DF, ${formatarData((i.aceites.autorizacao?.em ?? new Date().toISOString()).slice(0, 10))}.`, { espaco: 14 });
  await blocoAceite(w, i.aceites.autorizacao, url);
  if (regras && cfg.regras_texto.trim()) {
    w.novaPagina();
    w.titulo("Anexo — Regras do acampamento");
    w.texto(cfg.regras_texto, { tamanho: 10.5 });
    if (i.aceites.regras) w.texto(`Regras aceitas em ${formatarDataHora(i.aceites.regras.em)}.`, { tamanho: 9, cor: CINZA });
  }
  return doc.save();
}

export async function pdfFichaMedica(i: Inscricao, cfg: Cfg, url: string) {
  const { doc, w } = await novo(`Inscrição nº ${i.numero} · ${i.nome} · Ficha de saúde — CONFIDENCIAL`);
  w.cabecalho(cfg, i.numero);
  w.titulo("Ficha de Saúde");
  const s = i.saude ?? {};
  const idade = idadeNoAcampamento(i.data_nascimento, cfg);
  w.subtitulo("Acampante");
  w.campo("Nome", i.nome ?? "");
  w.campo("Nascimento", `${formatarData(i.data_nascimento)} (${idade} anos no acampamento)`);
  w.campo("Sexo", i.sexo === "F" ? "Feminino" : "Masculino");
  w.campo("Faixa", i.faixa ? FAIXA_LABEL[i.faixa] : "");
  w.subtitulo("Contato em caso de emergência");
  if (ehMenor(i, cfg)) {
    w.campo("Responsável", `${i.resp_nome} (${i.resp_parentesco})`);
    w.campo("Telefone", formatarTelefone(i.resp_telefone));
  } else {
    w.campo("Contato", i.emergencia_nome ?? "");
    w.campo("Telefone", formatarTelefone(i.emergencia_telefone));
  }
  w.subtitulo("Informações de saúde");
  w.campo("Plano de saúde", s.plano_saude ? `${s.plano_nome ?? ""}${s.plano_carteirinha ? ` · carteirinha ${s.plano_carteirinha}` : ""}` : "Não possui");
  w.campo("Alergias", s.tem_alergia ? `${(s.alergias_tipos ?? []).join(", ")}${s.alergias_descricao ? ` — ${s.alergias_descricao}` : ""}` : "Nenhuma informada");
  w.campo(
    "Medicação contínua",
    s.usa_medicacao && s.medicacoes?.length
      ? s.medicacoes.map((m) => `${m.nome}${m.dose ? ` (${m.dose})` : ""}${m.horario ? ` — ${m.horario}` : ""}`).join("\n")
      : "Nenhuma",
  );
  const cond = [...(s.condicoes ?? []).filter((c) => c !== "Outra"), s.condicoes_outras].filter(Boolean).join(", ");
  w.campo("Condições de saúde", cond || "Nenhuma informada");
  const rest = [...(s.restricoes_alimentares ?? []).filter((c) => c !== "Outra"), s.restricoes_outras].filter(Boolean).join(", ");
  w.campo("Restrição alimentar", rest || "Nenhuma");
  w.campo(
    "Medicação comum",
    s.autoriza_medicacao_comum
      ? "Autoriza analgésico/antitérmico de uso comum, se necessário"
      : "NÃO autoriza medicação sem contato prévio",
  );
  w.campo(
    "Atividade física",
    s.restricao_atividade ? `COM RESTRIÇÃO: ${s.restricao_atividade_descricao ?? ""}` : "Sem restrição informada",
  );
  if (s.observacoes) w.campo("Observações", s.observacoes);
  w.y -= 6;
  w.texto(textoDeclaracaoFicha(i, cfg), { espaco: 12 });
  await blocoAceite(w, i.aceites.ficha_medica, url);
  return doc.save();
}

/**
 * Formulário oficial do CNJ: "Autorização de viagem nacional — para menor de 16 anos desacompanhado,
 * autorizado por um responsável", preenchido com os dados da inscrição. O responsável assina no gov.br.
 */
export async function pdfTermoViagem(i: Inscricao, cfg: Cfg) {
  const v = i.viagem ?? {};
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Escritor(doc, f, b, `Inscrição nº ${i.numero} · ${cfg.nome_evento}`);
  const centro = (t: string, tam: number, fonte: PDFFont) => {
    const txt = seguro(t);
    w.page.drawText(txt, { x: (A4[0] - fonte.widthOfTextAtSize(txt, tam)) / 2, y: w.y - tam, size: tam, font: fonte });
    w.y -= tam * 1.6;
  };
  const dt = (iso?: string) => (iso ? formatarData(iso) : "____/____/______");
  const x = (sim: boolean) => (sim ? "( X )" : "(    )");
  const p = i.resp_parentesco ?? "";
  const tel = formatarTelefone(i.resp_telefone);
  const endMenor = v.mesmo_endereco !== false
    ? { e: v.endereco, c: v.cidade, uf: v.uf }
    : { e: v.menor_endereco, c: v.menor_cidade, uf: v.menor_uf };
  const hoje = new Date();
  const meses = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  const dataBr = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(hoje).split("-");

  w.y = A4[1] - 70;
  centro("FORMULÁRIO DE AUTORIZAÇÃO DE VIAGEM NACIONAL", 14, b);
  centro("(PARA MENOR DE 16 ANOS DESACOMPANHADO - AUTORIZADO POR UM RESPONSÁVEL)", 10, b);
  w.y -= 14;
  w.texto(`Esta Autorização de Viagem é válida até ${dt(cfg.data_fim)}.`, { espaco: 16 });
  w.texto(
    `Eu, ${i.resp_nome}, cédula de identidade nº ${v.resp_rg ?? "________"}, expedida pela ${v.resp_rg_orgao ?? "______"}, na data de ${dt(v.resp_rg_data)}, ` +
      `CPF nº ${formatarCpf(i.resp_cpf)}, endereço de domicílio ${v.endereco ?? "________"}, cidade ${v.cidade ?? "________"}, UF ${v.uf ?? "____"}, ` +
      `telefone de contato ${tel},`,
    { espaco: 8 },
  );
  w.texto(`na qualidade de ${x(p === "Mãe")} mãe    ${x(p === "Pai")} pai    ${x(p === "Tutor(a)")} tutor(a)    ${x(p === "Guardiã(o)")} guardiã(o)`, { espaco: 16 });
  w.texto("AUTORIZO a circular livremente, dentro do território nacional, desacompanhada(o)", { negrito: true, espaco: 10 });
  w.texto(
    `${i.nome}, nascido(a) em ${dt(i.data_nascimento ?? undefined)}, natural de ${v.menor_naturalidade ?? "________"}, ` +
      (v.menor_rg
        ? `cédula de identidade nº ${v.menor_rg}, expedida pela ${v.menor_rg_orgao}, na data de ${dt(v.menor_rg_data)}, `
        : "cédula de identidade: não possui, ") +
      `CPF nº ${formatarCpf(i.cpf)}, endereço de domicílio ${endMenor.e ?? "________"}, cidade ${endMenor.c ?? "________"}, UF ${endMenor.uf ?? "____"}.`,
    { espaco: 24 },
  );
  w.texto(`Local/Data: Brasília/DF, ${Number(dataBr[2])} de ${meses[Number(dataBr[1]) - 1]} de ${dataBr[0]}.`, { espaco: 46 });
  w.texto("Assinatura: _________________________________________________________", { espaco: 2 });
  w.texto("(assinatura de mãe, ou pai, ou responsável legal)", { tamanho: 10, espaco: 4 });
  w.texto("(Reconhecer firmas por semelhança ou autenticidade)", { tamanho: 10, espaco: 30 });
  w.texto(
    `Modelo oficial do CNJ (Resolução nº 295/2019). Finalidade: viagem no ônibus da Juventude da IPBSB para o ${cfg.local_evento}, de ${formatarData(cfg.data_inicio)} a ${formatarData(cfg.data_fim)}. ` +
      "Assine este arquivo eletronicamente no Assinador gov.br (assinador.iti.br), com conta prata ou ouro, e envie o PDF assinado pela página da inscrição. Não imprima nem converta o arquivo antes de assinar.",
    { tamanho: 8.5, cor: CINZA },
  );
  return doc.save();
}

export async function pdfRecibo(i: Inscricao, cfg: Cfg) {
  const { doc, w } = await novo(`Inscrição nº ${i.numero} · Comprovante de inscrição`);
  w.cabecalho(cfg, i.numero);
  w.titulo("Comprovante de Inscrição Confirmada");
  w.campo("Acampante", i.nome ?? "");
  w.campo("CPF", cpfMascarado(i.cpf));
  w.campo("Grupo", `Grupo ${i.grupo}`);
  w.campo("Transporte", i.transporte ? TRANSPORTE_LABEL[i.transporte] : "—");
  w.campo("Inscrição (lote)", `${formatarReais(i.valor_inscricao)} (lote ${i.lote ?? "—"})`);
  if (i.valor_onibus) w.campo("Ônibus", formatarReais(i.valor_onibus));
  if (i.valor_ajuste) w.campo("Ajuste/desconto", formatarReais(i.valor_ajuste));
  w.campo("Total pago", formatarReais(valorTotal(i)));
  w.campo("Pagamento confirmado", formatarDataHora(i.pagamento_confirmado_em));
  w.y -= 10;
  w.texto(`Saída no dia ${formatarData(cfg.data_inicio)}. Informações: ${cfg.email_contato}.`);
  if (precisaDocumentoComFoto(i, cfg)) w.texto(LEMBRETE_DOC_FOTO_TEXTO, { negrito: true });
  return doc.save();
}

/** Capa para separar acampantes na impressão em lote */
export async function pdfCapa(i: Inscricao, cfg: Cfg, quarto?: string) {
  const { doc, w } = await novo(`Inscrição nº ${i.numero}`);
  w.cabecalho(cfg, i.numero);
  w.y -= 120;
  w.texto(i.nome ?? "", { tamanho: 26, negrito: true });
  w.texto(
    [
      `Inscrição nº ${i.numero}`,
      `${idadeNoAcampamento(i.data_nascimento, cfg)} anos · ${i.faixa ?? ""}`,
      i.transporte ? TRANSPORTE_LABEL[i.transporte] : "",
      quarto ? `Quarto: ${quarto}` : "",
    ].filter(Boolean).join("  ·  "),
    { tamanho: 13, cor: CINZA },
  );
  return doc.save();
}

/** Junta PDFs e imagens (JPG/PNG) num único arquivo, na ordem recebida */
export async function juntar(partes: { bytes: Uint8Array; mime: string }[]) {
  const saida = await PDFDocument.create();
  for (const p of partes) {
    try {
      if (p.mime === "application/pdf") {
        const src = await PDFDocument.load(p.bytes, { ignoreEncryption: true });
        const paginas = await saida.copyPages(src, src.getPageIndices());
        paginas.forEach((pg) => saida.addPage(pg));
      } else if (p.mime === "image/png" || p.mime === "image/jpeg") {
        const img = p.mime === "image/png" ? await saida.embedPng(p.bytes) : await saida.embedJpg(p.bytes);
        const pg = saida.addPage(A4);
        const esc = Math.min((A4[0] - 2 * M) / img.width, (A4[1] - 2 * M) / img.height);
        pg.drawImage(img, { x: (A4[0] - img.width * esc) / 2, y: (A4[1] - img.height * esc) / 2, width: img.width * esc, height: img.height * esc });
      }
    } catch (e) {
      console.error("Não foi possível incluir um arquivo no lote", e);
    }
  }
  return saida.save();
}
