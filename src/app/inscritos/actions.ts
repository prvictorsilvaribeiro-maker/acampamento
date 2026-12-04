"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { inscricaoComAcesso, novoToken, urlBase } from "@/lib/acesso";
import { apenasDigitos, emailMascarado, nomeMascarado, normalizarNome } from "@/lib/regras";
import type { DadosViagem, Status } from "@/lib/tipos";
import { botaoEmail, enviarEmail, layoutEmail } from "@/lib/email";
import { registrarHistorico } from "@/lib/auth";
import { tipoArquivo, verificarPdfAssinado } from "@/lib/assinatura";
import { createHash } from "node:crypto";

export type ResultadoBusca = { numero: number; nome: string; status: Status; email: string };

/** Busca pública: devolve só nome mascarado, status e e-mail mascarado (nada de dados pessoais) */
export async function buscarInscricoes(termo: string): Promise<{ ok: boolean; erro?: string; itens: ResultadoBusca[] }> {
  const t = (termo ?? "").trim();
  const sql = db();
  let linhas: { numero: number; nome: string | null; status: Status; email: string }[] = [];
  const dig = apenasDigitos(t);
  if (/^\d{3,6}$/.test(t)) {
    linhas = await sql`select numero, nome, status, email from inscricoes where numero = ${Number(t)}`;
  } else if (dig.length === 11 && /^[\d.\-\s]+$/.test(t)) {
    linhas = await sql`select numero, nome, status, email from inscricoes where cpf = ${dig} order by numero desc`;
  } else {
    const partes = normalizarNome(t).split(" ").filter((p) => p.length >= 2);
    if (partes.length < 2)
      return { ok: false, erro: "Para buscar por nome, digite nome e sobrenome.", itens: [] };
    // todas as palavras precisam aparecer no nome (ex.: "daniel gouvea" acha "Daniel Ribeiro Gouvea")
    linhas = await sql`select numero, nome, status, email from inscricoes
      where nome_busca is not null
        and (select bool_and(strpos(' ' || nome_busca, ' ' || p) > 0) from unnest(${partes}::text[]) as p)
      order by numero desc limit 8`;
  }
  return {
    ok: true,
    itens: linhas.map((l) => ({ numero: l.numero, nome: nomeMascarado(l.nome), status: l.status, email: emailMascarado(l.email) })),
  };
}

/** Gera um novo link de acesso e envia para o e-mail da inscrição (invalida o link anterior) */
export async function enviarLinkAcesso(numero: number, pelaOrganizacao = false): Promise<{ ok: boolean; mensagem: string }> {
  const sql = db();
  const [i] = await sql<{ id: string; email: string; resp_email: string | null; nome: string | null }[]>`
    select id, email, resp_email, nome from inscricoes where numero = ${numero}`;
  if (!i) return { ok: false, mensagem: "Inscrição não encontrada." };
  const [recente] = await sql<{ n: number }[]>`
    select count(*)::int n from historico where inscricao_id = ${i.id} and acao = 'Link de acesso enviado'
      and criado_em > now() - interval '10 minutes'`;
  if (recente.n >= 3 && !pelaOrganizacao) return { ok: false, mensagem: "Muitos pedidos seguidos. Aguarde alguns minutos." };
  const { token, hash } = novoToken();
  await sql`update inscricoes set token_hash = ${hash} where id = ${i.id}`;
  await registrarHistorico(i.id, "inscrito", "Link de acesso enviado");
  const cfg = await getConfig();
  const link = `${await urlBase()}/inscritos/acesso?n=${numero}&t=${token}`;
  const corpo = layoutEmail(
    `Acesso à inscrição nº ${numero}`,
    `<p>Use o botão para abrir a inscrição${i.nome ? ` de <b>${i.nome}</b>` : ""} neste aparelho. Links anteriores deixam de funcionar.</p>${botaoEmail(link, "Abrir inscrição")}`,
  );
  for (const para of [i.email, i.resp_email].filter((e, k, a): e is string => !!e && a.indexOf(e) === k))
    await enviarEmail(para, `Acesso à inscrição nº ${numero} — ${cfg.nome_evento}`, corpo);
  return { ok: true, mensagem: `Enviamos o link para ${emailMascarado(i.email)}.` };
}

const MAX_BYTES = 4 * 1024 * 1024;

/** Upload feito pelo inscrito: autorização de viagem assinada (PDF) ou comprovante de pagamento */
export async function enviarDocumento(formData: FormData): Promise<{ ok: boolean; mensagem: string }> {
  const numero = Number(formData.get("numero"));
  const tipo = String(formData.get("tipo"));
  const arquivo = formData.get("arquivo");
  if (tipo !== "autorizacao_viagem") return { ok: false, mensagem: "Tipo inválido." };
  if (!(arquivo instanceof File) || arquivo.size === 0) return { ok: false, mensagem: "Selecione um arquivo." };
  if (arquivo.size > MAX_BYTES) return { ok: false, mensagem: "Arquivo maior que 4 MB." };

  const i = await inscricaoComAcesso(numero);
  if (!i) return { ok: false, mensagem: "Sem acesso a esta inscrição neste aparelho. Peça o link por e-mail." };

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const mime = tipoArquivo(bytes);
  if (!mime) return { ok: false, mensagem: "Envie um PDF, JPG ou PNG." };

  let observacao: string | null = null;
  if (tipo === "autorizacao_viagem") {
    if (!["aguardando_documentacao", "aguardando_aprovacao", "lista_espera"].includes(i.status))
      return { ok: false, mensagem: "Esta inscrição não está aguardando a autorização de viagem." };
    if (mime !== "application/pdf")
      return { ok: false, mensagem: "Envie o PDF assinado baixado do gov.br (foto ou print perde a assinatura digital)." };
    const v = verificarPdfAssinado(bytes, i.resp_nome);
    if (!v.assinado) return { ok: false, mensagem: "Não encontramos assinatura digital neste PDF. Assine no gov.br e envie o arquivo baixado de lá." };
    observacao = `Verificação automática: ${v.resumo}`;
  }

  const sql = db();
  const sha = createHash("sha256").update(bytes).digest("hex");
  await sql`insert into documentos (inscricao_id, tipo, nome_arquivo, mime, tamanho, conteudo, sha256, enviado_por, observacao)
    values (${i.id}, ${tipo}, ${arquivo.name.slice(0, 120)}, ${mime}, ${bytes.length}, ${Buffer.from(bytes)}, ${sha}, 'inscrito', ${observacao})`;
  if (tipo === "autorizacao_viagem" && i.status === "aguardando_documentacao")
    await sql`update inscricoes set status = 'aguardando_aprovacao', atualizado_em = now() where id = ${i.id}`;
  await registrarHistorico(i.id, "inscrito", tipo === "autorizacao_viagem" ? "Autorização de viagem enviada" : "Comprovante de pagamento enviado", observacao ?? undefined);
  revalidatePath(`/inscritos/${numero}`);
  return {
    ok: true,
    mensagem: tipo === "autorizacao_viagem"
      ? "Autorização recebida! A inscrição seguiu para aprovação da organização."
      : "Comprovante recebido! A organização vai conferir o pagamento.",
  };
}

const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

/** Dados extras do formulário oficial de autorização de viagem (CNJ) */
export async function salvarDadosViagem(numero: number, d: DadosViagem): Promise<{ ok: boolean; mensagem: string }> {
  const i = await inscricaoComAcesso(numero);
  if (!i) return { ok: false, mensagem: "Sem acesso a esta inscrição neste aparelho." };
  const t = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const data = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const limpo: DadosViagem = {
    resp_rg: t(d.resp_rg, 30), resp_rg_orgao: t(d.resp_rg_orgao, 30), resp_rg_data: data(d.resp_rg_data),
    endereco: t(d.endereco, 160), cidade: t(d.cidade, 60), uf: t(d.uf, 2).toUpperCase(),
    menor_naturalidade: t(d.menor_naturalidade, 60),
    menor_rg: t(d.menor_rg, 30), menor_rg_orgao: t(d.menor_rg_orgao, 30), menor_rg_data: data(d.menor_rg_data),
    mesmo_endereco: d.mesmo_endereco !== false,
    menor_endereco: t(d.menor_endereco, 160), menor_cidade: t(d.menor_cidade, 60), menor_uf: t(d.menor_uf, 2).toUpperCase(),
  };
  if (!limpo.resp_rg || !limpo.resp_rg_orgao || !limpo.resp_rg_data) return { ok: false, mensagem: "Preencha RG, órgão expedidor e data de expedição do responsável." };
  if (!limpo.endereco || !limpo.cidade || !UFS.includes(limpo.uf!)) return { ok: false, mensagem: "Preencha endereço, cidade e UF do responsável." };
  if (!limpo.menor_naturalidade) return { ok: false, mensagem: "Informe a naturalidade do acampante (cidade/UF onde nasceu)." };
  if (limpo.menor_rg && (!limpo.menor_rg_orgao || !limpo.menor_rg_data)) return { ok: false, mensagem: "Complete o órgão expedidor e a data do RG do acampante." };
  if (!limpo.mesmo_endereco && (!limpo.menor_endereco || !limpo.menor_cidade || !UFS.includes(limpo.menor_uf!)))
    return { ok: false, mensagem: "Preencha o endereço do acampante." };
  await db()`update inscricoes set viagem = ${db().json(limpo)}, atualizado_em = now() where id = ${i.id}`;
  await registrarHistorico(i.id, "inscrito", "Dados da autorização de viagem preenchidos");
  return { ok: true, mensagem: "Dados salvos. Agora baixe o formulário e assine no gov.br." };
}
