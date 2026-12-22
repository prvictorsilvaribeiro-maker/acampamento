"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getConfig, vagasOcupadas } from "@/lib/config";
import { criarSessao, encerrarSessao, exigirOrganizador, registrarHistorico } from "@/lib/auth";
import { urlBase } from "@/lib/acesso";
import { botaoEmail, enviarEmail, layoutEmail } from "@/lib/email";
import { enviarLinkAcesso } from "@/app/inscritos/actions";
import { tipoArquivo, verificarPdfAssinado } from "@/lib/assinatura";
import { formatarReais, idadeNoAcampamento, precisaAutorizacaoViagem, valorTotal } from "@/lib/regras";
import type { Inscricao, Janela, Lote } from "@/lib/tipos";
import { COLUNA_ENVIO, type TipoMensagem } from "@/lib/whatsapp";
import { MODELOS_PADRAO, TITULOS_MODELO, type TipoModelo } from "@/lib/mensagens";
import { lerComprovante } from "@/lib/leitura-comprovante";

type Msg = { ok: boolean; mensagem: string };

// ---------- sessão ----------

export async function entrar(_: Msg | null, fd: FormData): Promise<Msg> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  const [o] = await db()<{ id: string; nome: string; email: string; papel: "admin" | "organizador"; senha_hash: string }[]>`
    select id, nome, email, papel, senha_hash from organizadores where email = ${email} and ativo`;
  if (!o || !(await bcrypt.compare(senha, o.senha_hash))) return { ok: false, mensagem: "E-mail ou senha incorretos." };
  await criarSessao(o);
  redirect("/gestao");
}

export async function sair() {
  await encerrarSessao();
  redirect("/gestao/login");
}

// ---------- helpers ----------

async function carregar(id: string) {
  const [i] = await db()<Inscricao[]>`select * from inscricoes where id = ${id}`;
  if (!i) throw new Error("Inscrição não encontrada");
  return i;
}

function escaparHtml(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function destinatarios(i: Inscricao) {
  return [i.email, i.resp_email].filter((e, k, a): e is string => !!e && a.indexOf(e) === k);
}

// ---------- ações sobre inscrições ----------

export async function aprovar(id: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  if (i.status !== "aguardando_aprovacao") return { ok: false, mensagem: "A inscrição não está aguardando aprovação." };
  const sql = db();
  const [pend] = await sql<{ n: number }[]>`
    select count(*)::int n from documentos where inscricao_id = ${id} and tipo = 'autorizacao_viagem' and status = 'recusado'
      and not exists (select 1 from documentos d2 where d2.inscricao_id = ${id} and d2.tipo = 'autorizacao_viagem' and d2.status <> 'recusado')`;
  if (pend.n) return { ok: false, mensagem: "A autorização de viagem foi recusada. Aguarde o reenvio." };
  await sql`update documentos set status = 'aprovado' where inscricao_id = ${id} and tipo = 'autorizacao_viagem' and status = 'pendente'`;
  await sql`
    update inscricoes set status = 'aguardando_pagamento', aprovada_em = now(), aprovada_por = ${org.email}, atualizado_em = now()
    where id = ${id}`;
  await registrarHistorico(id, org.email, "Inscrição aprovada");
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Aprovada. Agora envie a cobrança pelo WhatsApp com a mensagem pronta." };
}

export async function rejeitar(id: string, motivo: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  if (!motivo.trim()) return { ok: false, mensagem: "Escreva a mensagem ao inscrito." };
  if (["confirmada", "cancelada", "rejeitada"].includes(i.status)) return { ok: false, mensagem: "Não é possível rejeitar esta inscrição." };
  await db()`update inscricoes set status = 'rejeitada', motivo_rejeicao = ${motivo.trim()}, atualizado_em = now() where id = ${id}`;
  await registrarHistorico(id, org.email, "Inscrição rejeitada", motivo);
  const cfg = await getConfig();
  for (const para of destinatarios(i))
    await enviarEmail(para, `Sobre a inscrição nº ${i.numero} — ${cfg.nome_evento}`, layoutEmail(
      "Sobre a sua inscrição",
      `${i.nome ? `<p>Olá! Escrevemos sobre a inscrição de <b>${escaparHtml(i.nome)}</b>.</p>` : ""}` +
        motivo.trim().split(/\n+/).map((l) => `<p>${escaparHtml(l)}</p>`).join("") +
        `<p>Dúvidas: ${escaparHtml(cfg.email_contato)}</p>`,
    ));
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Inscrição rejeitada e inscrito avisado." };
}

export async function cancelar(id: string, motivo: string): Promise<Msg> {
  const org = await exigirOrganizador();
  await db()`update inscricoes set status = 'cancelada', motivo_rejeicao = ${motivo || null}, quarto_id = null, atualizado_em = now() where id = ${id}`;
  await registrarHistorico(id, org.email, "Inscrição cancelada (vaga liberada)", motivo);
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Inscrição cancelada. A vaga foi liberada." };
}

export async function reabrirAnalise(id: string): Promise<Msg> {
  const org = await exigirOrganizador();
  await db()`update inscricoes set status = 'aguardando_aprovacao', motivo_rejeicao = null, atualizado_em = now()
    where id = ${id} and status in ('rejeitada','cancelada','aguardando_documentacao')`;
  await registrarHistorico(id, org.email, "Inscrição voltou para análise");
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "A inscrição voltou para 'Aguardando aprovação'." };
}

/** Confirma o pagamento (feito fora do app, pelo WhatsApp); opcionalmente guarda o comprovante recebido */
export async function confirmarPagamento(fd: FormData): Promise<Msg> {
  const org = await exigirOrganizador();
  const id = String(fd.get("id"));
  const i = await carregar(id);
  if (i.status !== "aguardando_pagamento") return { ok: false, mensagem: "A inscrição não está aguardando pagamento." };
  const arquivo = fd.get("arquivo");
  const sql = db();
  if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > 4 * 1024 * 1024) return { ok: false, mensagem: "Comprovante maior que 4 MB." };
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const mime = tipoArquivo(bytes);
    if (!mime) return { ok: false, mensagem: "Envie PDF, JPG ou PNG." };
    await sql`insert into documentos (inscricao_id, tipo, nome_arquivo, mime, tamanho, conteudo, sha256, enviado_por, status)
      values (${id}, 'comprovante_pagamento', ${arquivo.name.slice(0, 120)}, ${mime}, ${bytes.length}, ${Buffer.from(bytes)},
              ${createHash("sha256").update(bytes).digest("hex")}, ${org.email}, 'aprovado')`;
  }
  await sql`update documentos set status = 'aprovado' where inscricao_id = ${id} and tipo = 'comprovante_pagamento' and status = 'pendente'`;
  const [atual] = await sql<Inscricao[]>`
    update inscricoes set status = 'confirmada', pagamento_confirmado_em = now(), pagamento_confirmado_por = ${org.email}, atualizado_em = now()
    where id = ${id} returning *`;
  await registrarHistorico(id, org.email, "Pagamento confirmado", formatarReais(valorTotal(atual)));
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Pagamento confirmado. Avise pelo WhatsApp com a mensagem pronta e o PDF." };
}

const ROTULO_ENVIO: Record<TipoMensagem, string> = {
  cobranca: "Cobrança", lembrete: "Lembrete de pagamento", confirmacao: "Confirmação", alocacao: "Aviso de alocação", espera: "Aviso de lista de espera",
};

/** Marca (ou desmarca) que a mensagem de WhatsApp foi enviada */
export async function marcarWhatsapp(id: string, tipo: TipoMensagem, enviado: boolean): Promise<Msg> {
  const org = await exigirOrganizador();
  const quando = enviado ? new Date() : null;
  try {
    await db()`update inscricoes set ${db()(COLUNA_ENVIO[tipo])} = ${quando} where id = ${id}`;
  } catch {
    return { ok: false, mensagem: "Falta rodar no Supabase o SQL desta mensagem (lembrete ou aviso de alocação)." };
  }
  if (enviado) await registrarHistorico(id, org.email, `${ROTULO_ENVIO[tipo]} enviado(a) pelo WhatsApp`);
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: enviado ? "Marcada como enviada." : "Voltou para pendentes." };
}

/** Envia por e-mail o mesmo texto da mensagem (o que estiver na caixa) e marca como enviada */
export async function enviarMensagemEmail(id: string, tipo: TipoMensagem, texto: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  const para = destinatarios(i);
  if (!para.length) return { ok: false, mensagem: "A inscrição não tem e-mail cadastrado. Use o WhatsApp." };
  const t = (texto ?? "").replace(/\r/g, "").trim();
  if (!t) return { ok: false, mensagem: "A mensagem está vazia." };
  const cfg = await getConfig();
  const assunto = {
    cobranca: `Inscrição nº ${i.numero} aprovada — pagamento`,
    lembrete: `Inscrição nº ${i.numero} — lembrete de pagamento`,
    alocacao: `Inscrição nº ${i.numero} — sobre a alocação das vagas`,
    confirmacao: `Inscrição nº ${i.numero} confirmada`,
    espera: `Inscrição nº ${i.numero} — lista de espera`,
  }[tipo];
  const titulo = { cobranca: "Inscrição aprovada", lembrete: "Lembrete de pagamento", alocacao: "Alocação das vagas", confirmacao: "Inscrição confirmada", espera: "Lista de espera" }[tipo];
  const r = await enviarEmail(para.join(", "), `${assunto} · ${cfg.nome_evento}`, layoutEmail(titulo, textoParaHtml(t)));
  if (!r.ok) return { ok: false, mensagem: "Não foi possível enviar o e-mail agora. Tente de novo ou use o WhatsApp." };
  const sql = db();
  const col = sql(COLUNA_ENVIO[tipo]);
  await sql`update inscricoes set ${col} = coalesce(${col}, now()) where id = ${id}`.catch(() => null);
  await registrarHistorico(id, org.email, `${ROTULO_ENVIO[tipo]} enviado(a) por e-mail`, para.join(", "));
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: `E-mail enviado para ${para.join(" e ")}.` };
}

/** Texto no formato do WhatsApp → HTML de e-mail (*negrito*, links clicáveis, quebras de linha) */
function textoParaHtml(t: string) {
  return t.split(/\n{2,}/).map((par) =>
    `<p>${escaparHtml(par)
      .replace(/\*([^*\n]+)\*/g, "<b>$1</b>")
      .replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" style="color:#14532d">${u}</a>`)
      .replace(/\n/g, "<br>")}</p>`).join("");
}

// ---------- lista de espera ----------

/** Manda para a lista de espera (ex.: não há cama no quarto adequado) */
export async function moverParaListaEspera(id: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  if (!["aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento"].includes(i.status))
    return { ok: false, mensagem: "Só inscrições ainda não confirmadas podem ir para a lista de espera." };
  await db()`update inscricoes set status = 'lista_espera', quarto_id = null, aprovada_em = null, aprovada_por = null,
    whatsapp_espera_em = null, atualizado_em = now() where id = ${id}`;
  await registrarHistorico(id, org.email, "Movida para a lista de espera");
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Inscrição na lista de espera. O aviso está na fila do WhatsApp." };
}

/** Chama alguém da lista de espera (sem ordem obrigatória): aprova e, se informado, já coloca no quarto */
export async function chamarDaLista(id: string, quartoId: string | null): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  if (i.status !== "lista_espera") return { ok: false, mensagem: "Esta inscrição não está na lista de espera." };
  const sql = db();
  const cfg = await getConfig();

  if (quartoId) {
    const [q] = await sql<{ nome: string; capacidade: number; sexo: string; ocupacao: number }[]>`
      select q.nome, q.capacidade, q.sexo, (select count(*)::int from inscricoes x where x.quarto_id = q.id) ocupacao
      from quartos q where q.id = ${quartoId}`;
    if (!q) return { ok: false, mensagem: "Quarto não encontrado." };
    if (q.sexo !== i.sexo) return { ok: false, mensagem: "O quarto é de outro sexo." };
    if (q.ocupacao >= q.capacidade) return { ok: false, mensagem: `O ${q.nome} está lotado.` };
  }

  // Menor de 16 no ônibus sem autorização enviada: chamado, mas precisa enviar o documento antes da cobrança
  const [doc] = await sql<{ id: string; status: string }[]>`
    select id, status from documentos where inscricao_id = ${id} and tipo = 'autorizacao_viagem' and status <> 'recusado'
    order by criado_em desc limit 1`;
  const faltaDoc = precisaAutorizacaoViagem(i, cfg) && !doc;
  if (doc?.status === "pendente") await sql`update documentos set status = 'aprovado' where id = ${doc.id}`;

  const ocupadasAntes = await vagasOcupadas();
  if (faltaDoc) {
    await sql`update inscricoes set status = 'aguardando_documentacao', quarto_id = ${quartoId}, atualizado_em = now() where id = ${id}`;
  } else {
    await sql`update inscricoes set status = 'aguardando_pagamento', aprovada_em = now(), aprovada_por = ${org.email},
      quarto_id = ${quartoId}, whatsapp_cobranca_em = null, atualizado_em = now() where id = ${id}`;
  }
  await registrarHistorico(id, org.email, "Chamada da lista de espera", faltaDoc ? "Aguardando autorização de viagem" : "Aprovada");
  revalidatePath("/gestao", "layout");
  const acima = ocupadasAntes + 1 > cfg.vagas ? ` Atenção: agora são ${ocupadasAntes + 1} vagas ocupadas para ${cfg.vagas} configuradas.` : "";
  return {
    ok: true,
    mensagem: (faltaDoc
      ? "Chamada! Falta a autorização de viagem (gov.br): avise a família; depois do envio, aprove normalmente."
      : "Chamada e aprovada! A cobrança está na fila do WhatsApp.") + acima,
  };
}

/** O organizador envia por e-mail o link de acesso da inscrição, quando precisar */
export async function enviarLinkPorEmail(id: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const i = await carregar(id);
  const r = await enviarLinkAcesso(i.numero, true);
  if (r.ok) await registrarHistorico(id, org.email, "Link da inscrição enviado por e-mail pela organização");
  return { ok: r.ok, mensagem: r.mensagem };
}

export async function avaliarDocumento(docId: string, aprovado: boolean, observacao: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const sql = db();
  const [d] = await sql<{ inscricao_id: string; tipo: string }[]>`
    update documentos set status = ${aprovado ? "aprovado" : "recusado"}, observacao = ${observacao || null}
    where id = ${docId} returning inscricao_id, tipo`;
  if (!d) return { ok: false, mensagem: "Documento não encontrado." };
  await registrarHistorico(d.inscricao_id, org.email, aprovado ? "Documento aprovado" : "Documento recusado", observacao);
  if (!aprovado && d.tipo === "autorizacao_viagem") {
    const i = await carregar(d.inscricao_id);
    await sql`update inscricoes set status = 'aguardando_documentacao' where id = ${i.id} and status = 'aguardando_aprovacao'`;
    for (const para of destinatarios(i))
      await enviarEmail(para, `Inscrição nº ${i.numero}: reenvie a autorização de viagem`, layoutEmail(
        "Precisamos de uma nova autorização de viagem",
        `<p>${observacao || "O arquivo enviado não pôde ser validado."}</p>${botaoEmail(`${await urlBase()}/inscritos/${i.numero}`, "Enviar novamente")}`,
      ));
  }
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: aprovado ? "Documento aprovado." : "Documento recusado e inscrito avisado." };
}

export async function ajustarValor(id: string, ajuste: number, motivo: string): Promise<Msg> {
  const org = await exigirOrganizador();
  if (!Number.isFinite(ajuste)) return { ok: false, mensagem: "Valor inválido." };
  await db()`update inscricoes set valor_ajuste = ${ajuste}, atualizado_em = now() where id = ${id}`;
  await registrarHistorico(id, org.email, "Ajuste de valor", `${formatarReais(ajuste)} — ${motivo}`);
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Valor ajustado. A mensagem de cobrança já mostra o novo total." };
}

export async function salvarObservacao(id: string, texto: string): Promise<Msg> {
  const org = await exigirOrganizador();
  await db()`update inscricoes set observacoes_gestao = ${texto.slice(0, 2000) || null} where id = ${id}`;
  await registrarHistorico(id, org.email, "Observação interna atualizada");
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Observação salva." };
}

// ---------- quartos ----------

export async function criarQuarto(fd: FormData): Promise<Msg> {
  await exigirOrganizador();
  const nome = String(fd.get("nome") ?? "").trim();
  const sexo = String(fd.get("sexo"));
  const capacidade = Number(fd.get("capacidade"));
  const conselheiro = String(fd.get("conselheiro") ?? "").trim() || null;
  if (!nome || !["M", "F"].includes(sexo) || !(capacidade > 0)) return { ok: false, mensagem: "Preencha nome, sexo e capacidade." };
  await db()`insert into quartos (nome, sexo, capacidade, conselheiro) values (${nome}, ${sexo}, ${capacidade}, ${conselheiro})`;
  revalidatePath("/gestao/quartos");
  return { ok: true, mensagem: "Quarto criado." };
}

export async function excluirQuarto(id: string): Promise<Msg> {
  await exigirOrganizador();
  await db()`delete from quartos where id = ${id}`;
  revalidatePath("/gestao/quartos");
  return { ok: true, mensagem: "Quarto excluído (acampantes ficaram sem quarto)." };
}

export async function atribuirQuarto(inscricaoId: string, quartoId: string | null): Promise<Msg> {
  const org = await exigirOrganizador();
  const sql = db();
  if (quartoId) {
    const [q] = await sql<{ capacidade: number; sexo: string; ocupacao: number }[]>`
      select q.capacidade, q.sexo, (select count(*)::int from inscricoes i where i.quarto_id = q.id and i.id <> ${inscricaoId}) ocupacao
      from quartos q where q.id = ${quartoId}`;
    const [i] = await sql<{ sexo: string }[]>`select sexo from inscricoes where id = ${inscricaoId}`;
    if (!q) return { ok: false, mensagem: "Quarto não encontrado." };
    if (q.sexo !== i?.sexo) return { ok: false, mensagem: "O quarto é de outro sexo." };
    if (q.ocupacao >= q.capacidade) return { ok: false, mensagem: "Quarto lotado." };
  }
  await sql`update inscricoes set quarto_id = ${quartoId} where id = ${inscricaoId}`;
  await registrarHistorico(inscricaoId, org.email, "Quarto alterado");
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Quarto atualizado." };
}

/** Distribui automaticamente quem está sem quarto (confirmados e aguardando pagamento), agrupando por sexo e idade */
export async function distribuirQuartos(): Promise<Msg> {
  const org = await exigirOrganizador();
  const sql = db();
  const cfg = await getConfig();
  const quartos = await sql<{ id: string; sexo: string; capacidade: number; ocupacao: number }[]>`
    select q.id, q.sexo, q.capacidade, (select count(*)::int from inscricoes i where i.quarto_id = q.id) ocupacao
    from quartos q order by q.nome`;
  const sem = await sql<{ id: string; sexo: string; data_nascimento: string; faixa: string }[]>`
    select id, sexo, data_nascimento, faixa from inscricoes
    where quarto_id is null and status in ('confirmada','aguardando_pagamento') and faixa <> 'CONSELHEIRO'
    order by data_nascimento desc`;
  let alocados = 0;
  for (const p of sem) {
    const idade = idadeNoAcampamento(p.data_nascimento, cfg) ?? 0;
    // prefere quarto do mesmo sexo com gente da mesma faixa etária (UPA x UMP) e com vaga
    const candidatos = quartos.filter((q) => q.sexo === p.sexo && q.ocupacao < q.capacidade);
    if (!candidatos.length) continue;
    const faixaDe = async (qid: string) => {
      const [r] = await sql<{ menores: number; total: number }[]>`
        select count(*) filter (where faixa = 'UPA')::int menores, count(*)::int total from inscricoes where quarto_id = ${qid}`;
      return r;
    };
    let escolhido = candidatos[0];
    for (const q of candidatos) {
      const r = await faixaDe(q.id);
      const mesmaFaixa = r.total === 0 || (idade < 18 ? r.menores === r.total : r.menores === 0);
      if (mesmaFaixa) { escolhido = q; break; }
    }
    await sql`update inscricoes set quarto_id = ${escolhido.id} where id = ${p.id}`;
    escolhido.ocupacao++;
    alocados++;
  }
  await registrarHistorico(null, org.email, "Distribuição automática de quartos", `${alocados} alocados`);
  revalidatePath("/gestao/quartos");
  return { ok: true, mensagem: alocados ? `${alocados} acampante(s) alocado(s).` : "Ninguém para alocar (ou não há vagas nos quartos)." };
}

// ---------- configuração (admin) ----------

export async function salvarConfiguracao(fd: FormData): Promise<Msg> {
  const org = await exigirOrganizador("admin");
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const janelas: Janela[] = [1, 2, 3].map((n) => ({ grupo: n as 1 | 2 | 3, abertura: g(`g${n}_abertura`), fechamento: g(`g${n}_fechamento`) }));
  const lotes: Lote[] = [1, 2, 3, 4]
    .map((n) => ({ ate: g(`l${n}_ate`), valor: Number(g(`l${n}_valor`).replace(",", ".")) }))
    .filter((l) => l.ate && l.valor > 0);
  const dataOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!dataOk(g("data_inicio")) || !dataOk(g("data_fim"))) return { ok: false, mensagem: "Datas do acampamento inválidas." };
  if (janelas.some((j) => !dataOk(j.abertura) || !dataOk(j.fechamento) || j.abertura > j.fechamento))
    return { ok: false, mensagem: "Confira as janelas dos grupos." };
  if (!lotes.length) return { ok: false, mensagem: "Informe pelo menos um lote." };
  const linkGrupo = g("link_grupo_whatsapp").trim();
  if (linkGrupo && !/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/.test(linkGrupo))
    return { ok: false, mensagem: "O link do grupo deve começar com https://chat.whatsapp.com/" };
  await db()`update configuracao set
    nome_evento = ${g("nome_evento")}, local_evento = ${g("local_evento")}, data_inicio = ${g("data_inicio")}, data_fim = ${g("data_fim")},
    vagas = ${Number(g("vagas")) || 200}, valor_onibus = ${Number(g("valor_onibus").replace(",", ".")) || 0},
    janelas_grupos = ${db().json(janelas)}, lotes = ${db().json(lotes)}, prazo_pagamento_dias = ${Number(g("prazo_pagamento_dias")) || 5},
    email_contato = ${g("email_contato")}, regras_texto = ${String(fd.get("regras_texto") ?? "")},
    link_grupo_whatsapp = ${linkGrupo}, atualizado_em = now()
    where id = 1`;
  await registrarHistorico(null, org.email, "Configuração do evento alterada");
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Configuração salva." };
}

export async function criarOrganizador(fd: FormData): Promise<Msg> {
  const org = await exigirOrganizador("admin");
  const nome = String(fd.get("nome") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  const papel = fd.get("papel") === "admin" ? "admin" : "organizador";
  if (!nome || !email.includes("@") || senha.length < 8) return { ok: false, mensagem: "Informe nome, e-mail e senha (mínimo 8 caracteres)." };
  await db()`insert into organizadores (nome, email, senha_hash, papel) values (${nome}, ${email}, ${await bcrypt.hash(senha, 10)}, ${papel})
    on conflict (email) do update set nome = excluded.nome, senha_hash = excluded.senha_hash, papel = excluded.papel, ativo = true`;
  await registrarHistorico(null, org.email, "Organizador cadastrado", email);
  revalidatePath("/gestao/configuracao");
  return { ok: true, mensagem: `${nome} pode entrar na Gestão.` };
}

export async function desativarOrganizador(id: string): Promise<Msg> {
  const org = await exigirOrganizador("admin");
  if (id === org.id) return { ok: false, mensagem: "Você não pode desativar a si mesmo." };
  await db()`update organizadores set ativo = false where id = ${id}`;
  revalidatePath("/gestao/configuracao");
  return { ok: true, mensagem: "Acesso removido." };
}

/** LGPD: apaga fichas de saúde e documentos após o acampamento */
export async function apagarDadosSaude(): Promise<Msg> {
  const org = await exigirOrganizador("admin");
  const cfg = await getConfig();
  const hoje = new Date().toISOString().slice(0, 10);
  if (hoje <= cfg.data_fim) return { ok: false, mensagem: "Disponível só depois do fim do acampamento." };
  const sql = db();
  await sql`update inscricoes set saude = '{}'::jsonb, viagem = '{}'::jsonb`;
  await sql`delete from documentos where tipo = 'autorizacao_viagem'`;
  await registrarHistorico(null, org.email, "Dados de saúde e autorizações apagados (LGPD)");
  return { ok: true, mensagem: "Fichas de saúde e autorizações de viagem apagadas." };
}

// ---------- modelos de mensagem (admin) ----------

export async function salvarModeloMensagem(tipo: TipoModelo, texto: string): Promise<Msg> {
  const org = await exigirOrganizador("admin");
  if (!(tipo in MODELOS_PADRAO)) return { ok: false, mensagem: "Tipo de mensagem inválido." };
  const t = (texto ?? "").replace(/\r/g, "").trim();
  if (t.length > 4000) return { ok: false, mensagem: "Mensagem muito longa (máx. 4.000 caracteres)." };
  const padrao = !t || t === MODELOS_PADRAO[tipo].trim();
  const sql = db();
  const [col] = await sql`select 1 from information_schema.columns where table_name = 'configuracao' and column_name = 'mensagens'`;
  if (!col) return { ok: false, mensagem: "Falta rodar no Supabase o SQL db/migracao-mensagens.sql." };
  if (padrao) await sql`update configuracao set mensagens = coalesce(mensagens, '{}'::jsonb) - ${tipo}, atualizado_em = now() where id = 1`;
  else await sql`update configuracao set mensagens = coalesce(mensagens, '{}'::jsonb) || jsonb_build_object(${tipo}::text, ${t}::text), atualizado_em = now() where id = 1`;
  await registrarHistorico(null, org.email, padrao ? `Mensagem "${TITULOS_MODELO[tipo].titulo}" voltou ao padrão` : `Mensagem "${TITULOS_MODELO[tipo].titulo}" alterada`);
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: padrao ? "Mensagem padrão restaurada." : "Mensagem salva." };
}

// ---------- pagamentos (parcelas) ----------

async function salvarComprovante(id: string, arquivo: File, autor: string): Promise<{ docId: string } | { erro: string }> {
  if (arquivo.size > 4 * 1024 * 1024) return { erro: "Comprovante maior que 4 MB." };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const mime = tipoArquivo(bytes);
  if (!mime) return { erro: "Envie PDF, JPG ou PNG." };
  const [d] = await db()<{ id: string }[]>`
    insert into documentos (inscricao_id, tipo, nome_arquivo, mime, tamanho, conteudo, sha256, enviado_por, status)
    values (${id}, 'comprovante_pagamento', ${arquivo.name.slice(0, 120)}, ${mime}, ${bytes.length}, ${Buffer.from(bytes)},
            ${createHash("sha256").update(bytes).digest("hex")}, ${autor}, 'aprovado')
    returning id`;
  return { docId: d.id };
}

/** Lê valor e data de um comprovante em PDF para pré-preencher o formulário */
export async function lerValorComprovante(fd: FormData): Promise<{ valor: number | null; data: string | null }> {
  await exigirOrganizador();
  const arquivo = fd.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0 || arquivo.size > 4 * 1024 * 1024) return { valor: null, data: null };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (tipoArquivo(bytes) !== "application/pdf") return { valor: null, data: null };
  return lerComprovante(bytes);
}

export async function registrarPagamento(fd: FormData): Promise<Msg> {
  const org = await exigirOrganizador();
  const id = String(fd.get("id"));
  const i = await carregar(id);
  if (!["aguardando_pagamento", "confirmada"].includes(i.status))
    return { ok: false, mensagem: "Só dá para registrar pagamento de inscrição aprovada ou confirmada." };
  const valor = Math.round(Number(String(fd.get("valor") ?? "").replace(/\./g, "").replace(",", ".")) * 100) / 100;
  if (!(valor > 0)) return { ok: false, mensagem: "Informe o valor pago." };
  const data = String(fd.get("data") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, mensagem: "Informe a data do pagamento." };
  const obs = String(fd.get("observacao") ?? "").trim().slice(0, 300) || null;
  let docId: string | null = null;
  const arquivo = fd.get("arquivo");
  if (arquivo instanceof File && arquivo.size > 0) {
    const r = await salvarComprovante(id, arquivo, org.email);
    if ("erro" in r) return { ok: false, mensagem: r.erro };
    docId = r.docId;
  }
  const sql = db();
  await sql`insert into pagamentos (inscricao_id, valor, pago_em, documento_id, observacao, registrado_por)
    values (${id}, ${valor}, ${data}, ${docId}, ${obs}, ${org.email})`;
  const [{ pago }] = await sql<{ pago: number }[]>`select coalesce(sum(valor), 0)::float pago from pagamentos where inscricao_id = ${id}`;
  const total = valorTotal(i);
  await registrarHistorico(id, org.email, "Pagamento registrado", `${formatarReais(valor)} · total pago ${formatarReais(pago)} de ${formatarReais(total)}`);
  revalidatePath("/gestao", "layout");
  const falta = total - pago;
  return {
    ok: true,
    mensagem: falta > 0.009
      ? `Pagamento de ${formatarReais(valor)} registrado. Falta ${formatarReais(falta)}.`
      : i.status === "aguardando_pagamento"
        ? "Pagamento registrado: inscrição 100% paga. Agora é só confirmar a inscrição."
        : "Pagamento registrado: inscrição 100% paga.",
  };
}

export async function removerPagamento(pagamentoId: string): Promise<Msg> {
  const org = await exigirOrganizador();
  const sql = db();
  const [p] = await sql<{ inscricao_id: string; valor: number; documento_id: string | null }[]>`
    delete from pagamentos where id = ${pagamentoId} returning inscricao_id, valor, documento_id`;
  if (!p) return { ok: false, mensagem: "Pagamento não encontrado." };
  if (p.documento_id) await sql`delete from documentos where id = ${p.documento_id}`;
  await registrarHistorico(p.inscricao_id, org.email, "Pagamento removido", formatarReais(p.valor));
  revalidatePath("/gestao", "layout");
  return { ok: true, mensagem: "Pagamento removido." };
}

/** A organização anexa a autorização de viagem recebida por fora (WhatsApp/e-mail) */
export async function anexarAutorizacaoGestao(fd: FormData): Promise<Msg> {
  const org = await exigirOrganizador();
  const id = String(fd.get("id"));
  const i = await carregar(id);
  const arquivo = fd.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { ok: false, mensagem: "Selecione o PDF." };
  if (arquivo.size > 4 * 1024 * 1024) return { ok: false, mensagem: "Arquivo maior que 4 MB." };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (tipoArquivo(bytes) !== "application/pdf") return { ok: false, mensagem: "Envie o PDF assinado no gov.br." };
  const v = verificarPdfAssinado(bytes, i.resp_nome);
  const observacao = `Anexado pela organização. Verificação automática: ${v.resumo}`;
  const sql = db();
  await sql`insert into documentos (inscricao_id, tipo, nome_arquivo, mime, tamanho, conteudo, sha256, enviado_por, observacao)
    values (${id}, 'autorizacao_viagem', ${arquivo.name.slice(0, 120)}, 'application/pdf', ${bytes.length}, ${Buffer.from(bytes)},
            ${createHash("sha256").update(bytes).digest("hex")}, ${org.email}, ${observacao})`;
  if (i.status === "aguardando_documentacao")
    await sql`update inscricoes set status = 'aguardando_aprovacao', atualizado_em = now() where id = ${id}`;
  await registrarHistorico(id, org.email, "Autorização de viagem anexada pela organização", v.resumo);
  revalidatePath("/gestao", "layout");
  return {
    ok: true,
    mensagem: v.assinado
      ? `Autorização anexada. ${v.resumo}. Confira e aprove o documento.`
      : "Autorização anexada, mas SEM assinatura digital. Confira antes de aprovar.",
  };
}
