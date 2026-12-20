// Regras de negócio puras (sem acesso a banco) — usadas no cliente e no servidor.
import type { Configuracao, Inscricao, Janela } from "./tipos";

/** Data de hoje em Brasília, AAAA-MM-DD */
export function hojeBrasilia(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function formatarData(iso: string | null | undefined): string {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function formatarDataHora(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatarReais(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Idade completa em `naData` (AAAA-MM-DD) */
export function idadeEm(nascimento: string, naData: string): number {
  const [an, mn, dn] = nascimento.split("-").map(Number);
  const [a, m, d] = naData.split("-").map(Number);
  let idade = a - an;
  if (m < mn || (m === mn && d < dn)) idade--;
  return idade;
}

/** Idade considerada é a do primeiro dia do acampamento */
export function idadeNoAcampamento(nascimento: string | null, cfg: Pick<Configuracao, "data_inicio">): number | null {
  if (!nascimento) return null;
  return idadeEm(nascimento, cfg.data_inicio);
}

export function ehMenor(i: Pick<Inscricao, "data_nascimento">, cfg: Pick<Configuracao, "data_inicio">) {
  const idade = idadeNoAcampamento(i.data_nascimento, cfg);
  return idade !== null && idade < 18;
}

/** Menor de 16 anos indo de ônibus (sem os pais) precisa do termo de viagem assinado no gov.br */
export function precisaAutorizacaoViagem(
  i: Pick<Inscricao, "data_nascimento" | "transporte">,
  cfg: Pick<Configuracao, "data_inicio">,
) {
  const idade = idadeNoAcampamento(i.data_nascimento, cfg);
  return idade !== null && idade < 16 && i.transporte === "onibus";
}

/** 16 anos ou mais no ônibus: basta levar documento oficial com foto no embarque */
export function precisaDocumentoComFoto(
  i: Pick<Inscricao, "data_nascimento" | "transporte">,
  cfg: Pick<Configuracao, "data_inicio">,
) {
  const idade = idadeNoAcampamento(i.data_nascimento, cfg);
  return idade !== null && idade >= 16 && i.transporte === "onibus";
}

/** Versão com *negrito* do WhatsApp */
export const LEMBRETE_DOC_FOTO = "IMPORTANTE: para o embarque é necessário levar *documento oficial com foto* (RG, CNH ou passaporte).";
/** Mesma frase sem a marcação do WhatsApp (telas, e-mail e PDF) */
export const LEMBRETE_DOC_FOTO_TEXTO = LEMBRETE_DOC_FOTO.replace(/\*/g, "");

/** Idade mínima para participar (na data de início do acampamento) */
export const IDADE_MINIMA = 13;

/** Faixas que a pessoa pode escolher pela idade no acampamento (17 e 18 escolhem entre UPA e UMP).
 *  Visitante não pode ir como conselheiro. */
export function opcoesFaixa(idade: number | null, visitante = false): ("UPA" | "UMP" | "CONSELHEIRO")[] {
  if (idade === null) return [];
  const base: ("UPA" | "UMP" | "CONSELHEIRO")[] =
    idade < 17 ? ["UPA"] : idade === 17 ? ["UPA", "UMP"] : idade === 18 ? ["UPA", "UMP", "CONSELHEIRO"] : ["UMP", "CONSELHEIRO"];
  return visitante ? base.filter((f) => f !== "CONSELHEIRO") : base;
}

/** "07/10/2007" -> "2007-10-07" (ou "" se inválida) */
export function dataBrParaIso(br: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!m) return "";
  const [, d, mes, a] = m;
  const dt = new Date(`${a}-${mes}-${d}T12:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.getUTCDate() !== Number(d) || dt.getUTCMonth() + 1 !== Number(mes)) return "";
  return `${a}-${mes}-${d}`;
}

export type SituacaoJanela = "aberta" | "futura" | "encerrada";

export function situacaoJanela(j: Janela, hoje = hojeBrasilia()): SituacaoJanela {
  if (hoje < j.abertura) return "futura";
  if (hoje > j.fechamento) return "encerrada";
  return "aberta";
}

/** Lote e valor pela data de envio da inscrição */
export function loteVigente(cfg: Pick<Configuracao, "lotes">, data = hojeBrasilia()): { lote: number; valor: number } | null {
  const lotes = [...cfg.lotes].sort((a, b) => a.ate.localeCompare(b.ate));
  for (let k = 0; k < lotes.length; k++) {
    if (data <= lotes[k].ate) return { lote: k + 1, valor: Number(lotes[k].valor) };
  }
  return null;
}

export function valorTotal(i: Pick<Inscricao, "valor_inscricao" | "valor_onibus" | "valor_ajuste">) {
  return Number(i.valor_inscricao ?? 0) + Number(i.valor_onibus ?? 0) + Number(i.valor_ajuste ?? 0);
}

/** Prazo de pagamento: N dias após o fechamento da janela do grupo (ou após a aprovação, o que for maior) */
/**
 * Prazo de pagamento: N dias (Configuração) a partir do envio da cobrança pelo WhatsApp.
 * Antes do envio, conta a partir de hoje (é a data que sai na mensagem); `somenteEnviada`
 * devolve null enquanto a cobrança não foi enviada.
 */
export function prazoPagamento(
  i: Pick<Inscricao, "whatsapp_cobranca_em">, cfg: Configuracao, somenteEnviada = false,
): string | null {
  if (somenteEnviada && !i.whatsapp_cobranca_em) return null;
  const base = hojeBrasilia(i.whatsapp_cobranca_em ? new Date(i.whatsapp_cobranca_em) : new Date());
  const d = new Date(`${base}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + cfg.prazo_pagamento_dias);
  return d.toISOString().slice(0, 10);
}

export function normalizarNome(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "Daniel Ribeiro Gouvea" -> "Daniel R. G." (para buscas públicas) */
export function nomeMascarado(nome: string | null) {
  if (!nome) return "—";
  const partes = nome.trim().split(/\s+/);
  return [partes[0], ...partes.slice(1).map((p) => `${p[0].toUpperCase()}.`)].join(" ");
}

export function emailMascarado(email: string) {
  const [u, d] = email.split("@");
  return `${u.slice(0, 2)}${"*".repeat(Math.max(2, u.length - 2))}@${d}`;
}

export function apenasDigitos(s: string) {
  return (s || "").replace(/\D/g, "");
}

export function cpfValido(valor: string) {
  const c = apenasDigitos(valor);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (base: string, peso: number) => {
    let soma = 0;
    for (const ch of base) soma += Number(ch) * peso--;
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(c.slice(0, 9), 10) === Number(c[9]) && dv(c.slice(0, 10), 11) === Number(c[10]);
}

export function formatarCpf(valor: string | null | undefined) {
  const c = apenasDigitos(valor ?? "");
  if (c.length !== 11) return valor ?? "";
  return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
}

/** CPF parcialmente oculto: ***.333.123-** */
export function cpfMascarado(valor: string | null | undefined) {
  const c = apenasDigitos(valor ?? "");
  if (c.length !== 11) return "";
  return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`;
}

export function formatarTelefone(valor: string | null | undefined) {
  const t = apenasDigitos(valor ?? "");
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
  return valor ?? "";
}

/** Rótulo do ajuste: "Desconto (15% da inscrição)", "Desconto", "Acréscimo"… (a % é deduzida do valor) */
export function rotuloAjuste(i: Pick<Inscricao, "valor_inscricao" | "valor_onibus" | "valor_ajuste">): string {
  const aj = Number(i.valor_ajuste ?? 0);
  if (aj >= 0) return aj > 0 ? "Acréscimo" : "Ajuste";
  const insc = Number(i.valor_inscricao ?? 0);
  const total = insc + Number(i.valor_onibus ?? 0);
  const pct = (base: number) => {
    if (!base) return null;
    const p = (-aj / base) * 100;
    const r = Math.round(p * 10) / 10;
    // só mostra se o desconto bate com uma porcentagem "redonda" (até 1 casa decimal)
    return Math.abs(Math.round(base * r) / 100 + aj) < 0.011 ? r : null;
  };
  const pi = pct(insc);
  if (pi !== null) return `Desconto (${String(pi).replace(".", ",")}% da inscrição)`;
  const pt = pct(total);
  if (pt !== null) return `Desconto (${String(pt).replace(".", ",")}% do total)`;
  return "Desconto";
}
