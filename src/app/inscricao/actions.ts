"use server";

import { db } from "@/lib/db";
import { getConfig, vagasOcupadas } from "@/lib/config";
import {
  evidenciaRequisicao, gravarCookieAcesso, inscricaoComAcesso, novoToken,
} from "@/lib/acesso";
import {
  IDADE_MINIMA, apenasDigitos, cpfValido, opcoesFaixa, ehMenor, formatarData, formatarReais, idadeNoAcampamento,
  loteVigente, normalizarNome, precisaAutorizacaoViagem, situacaoJanela,
} from "@/lib/regras";
import { textoAutorizacao, textoDeclaracaoFicha, textoPrivacidade, sha256 } from "@/lib/termos";
import type { Aceite, Inscricao, Saude, Status } from "@/lib/tipos";
import { PARENTESCOS, VINCULOS_GRUPO2 } from "@/lib/tipos";
import { registrarHistorico } from "@/lib/auth";

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const txt = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function iniciarInscricao(dados: { email: string; aceitePrivacidade: boolean }): Promise<Resultado<{ numero: number }>> {
  const email = txt(dados.email, 160).toLowerCase();
  if (!emailOk(email)) return { ok: false, erro: "Informe um e-mail válido." };
  if (!dados.aceitePrivacidade) return { ok: false, erro: "É preciso ler e aceitar o aviso de privacidade." };
  const cfg = await getConfig();
  if (!cfg.janelas_grupos.some((j) => situacaoJanela(j) === "aberta"))
    return { ok: false, erro: "Nenhum grupo está com inscrições abertas hoje." };

  const { token, hash } = novoToken();
  const ev = await evidenciaRequisicao();
  const textoHash = await sha256(textoPrivacidade(cfg).join("\n"));
  const aceite: Aceite = { em: new Date().toISOString(), ...ev, hash: textoHash, nome: "", cpf: "" };
  const [r] = await db()<{ id: string; numero: number }[]>`
    insert into inscricoes (email, token_hash, privacidade_aceita_em, aceites, etapa)
    values (${email}, ${hash}, now(), ${db().json({ privacidade: aceite })}, 1)
    returning id, numero`;
  await gravarCookieAcesso(r.numero, token);
  await registrarHistorico(r.id, "inscrito", "Inscrição iniciada");

  return { ok: true, numero: r.numero };
}

/** Campos que cada etapa pode gravar */
type DadosEtapa = Partial<{
  grupo: number; vinculo_grupo2: string; vinculo_nome: string; visitante: boolean; convidado_por: string;
  nome: string; sexo: string; data_nascimento: string; cpf: string;
  telefone: string;
  faixa: string; gincana: boolean | null; transporte: string;
  resp_nome: string; resp_cpf: string; resp_parentesco: string; resp_telefone: string; resp_email: string;
  emergencia_nome: string; emergencia_telefone: string;
  saude: Saude;
}>;

function validarEtapa(etapa: string, d: DadosEtapa, atual: Inscricao, cfg: Awaited<ReturnType<typeof getConfig>>): string | null {
  switch (etapa) {
    case "grupo": {
      const j = cfg.janelas_grupos.find((x) => x.grupo === d.grupo);
      if (!j) return "Escolha um grupo.";
      const s = situacaoJanela(j);
      if (s === "futura") return `As inscrições do Grupo ${d.grupo} abrem em ${formatarData(j.abertura)}.`;
      if (s === "encerrada") return `As inscrições do Grupo ${d.grupo} encerraram em ${formatarData(j.fechamento)}.`;
      if (d.grupo === 2 && !(d.vinculo_grupo2 && d.vinculo_grupo2 in VINCULOS_GRUPO2)) return "Informe seu vínculo com a IPBSB.";
      if (d.grupo === 2 && d.vinculo_grupo2 !== "juventude" && !txt(d.vinculo_nome)) return "Informe o nome do inscrito do Grupo 1.";
      if (d.grupo === 1 && d.visitante) return "O Grupo 1 é para membros da IPBSB. Visitantes se inscrevem pelo Grupo 2 ou 3.";
      if (d.grupo !== 1 && typeof d.visitante !== "boolean") return "Responda se você é visitante.";
      if (d.visitante && !txt(d.convidado_por)) return "Conte quem te convidou (ou a pessoa mais próxima de você na igreja).";
      return null;
    }
    case "pessoais": {
      if (txt(d.nome).split(/\s+/).length < 2) return "Informe o nome completo.";
      if (d.sexo !== "M" && d.sexo !== "F") return "Selecione o sexo.";
      if (!d.data_nascimento || !/^\d{4}-\d{2}-\d{2}$/.test(d.data_nascimento)) return "Informe a data de nascimento.";
      const idade = idadeNoAcampamento(d.data_nascimento, cfg)!;
      if (idade < IDADE_MINIMA) return `O acampamento é para quem tem ${IDADE_MINIMA} anos ou mais na data do acampamento.`;
      if (idade > 99) return "Confira a data de nascimento.";
      if (!cpfValido(d.cpf ?? "")) return "CPF inválido.";
      return null;
    }
    case "contato":
      if (apenasDigitos(d.telefone ?? "").length < 10) return "Informe o WhatsApp com DDD.";
      return null;
    case "participacao": {
      const idade = idadeNoAcampamento(atual.data_nascimento, cfg)!;
      const faixas = opcoesFaixa(idade, !!atual.visitante);
      if (!faixas.includes(d.faixa as "UPA")) return faixas.length === 1 ? `Com esta idade a participação é pela ${faixas[0]}.`
        : faixas.includes("CONSELHEIRO") && !d.faixa ? "Responda se você é conselheiro(a) ou acampante."
        : `Escolha se vai como ${faixas.filter((x) => x !== "CONSELHEIRO").join(" ou ")}.`;
      if (d.faixa === "UMP" && typeof d.gincana !== "boolean") return "Responda sobre as gincanas.";
      if (!["onibus", "proprio"].includes(d.transporte ?? "")) return "Responda se vai de ônibus.";
      return null;
    }
    case "responsavel": {
      if (ehMenor(atual, cfg)) {
        if (txt(d.resp_nome).split(/\s+/).length < 2) return "Informe o nome completo do responsável.";
        if (!cpfValido(d.resp_cpf ?? "")) return "CPF do responsável inválido.";
        if (apenasDigitos(d.resp_cpf ?? "") === atual.cpf) return "O CPF do responsável deve ser diferente do CPF do acampante.";
        if (!PARENTESCOS.includes(d.resp_parentesco ?? "")) return "Selecione o parentesco.";
        if (apenasDigitos(d.resp_telefone ?? "").length < 10) return "Informe o telefone do responsável com DDD.";
        if (d.resp_email && !emailOk(d.resp_email)) return "E-mail do responsável inválido.";
      } else {
        if (!txt(d.emergencia_nome)) return "Informe um contato de emergência.";
        if (apenasDigitos(d.emergencia_telefone ?? "").length < 10) return "Informe o telefone do contato com DDD.";
      }
      return null;
    }
    case "saude1":
      if (typeof d.saude?.plano_saude !== "boolean") return "Responda sobre o plano de saúde.";
      if (d.saude.plano_saude && !txt(d.saude.plano_nome)) return "Informe o nome do plano de saúde.";
      if (typeof d.saude.tem_alergia !== "boolean") return "Responda sobre alergias.";
      if (d.saude.tem_alergia && !(d.saude.alergias_tipos?.length)) return "Selecione o tipo de alergia.";
      if (d.saude.tem_alergia && !txt(d.saude.alergias_descricao)) return "Descreva a alergia (a quê e qual reação).";
      return null;
    case "saude2":
      if (typeof d.saude?.usa_medicacao !== "boolean") return "Responda sobre medicação contínua.";
      if (d.saude.usa_medicacao) {
        const meds = d.saude.medicacoes ?? [];
        if (!meds.length) return "Informe a medicação.";
        const k = meds.findIndex((m) => !txt(m.nome) || !txt(m.dose) || !txt(m.horario));
        if (k >= 0) return `Preencha remédio, dose e horário do ${k + 1}º remédio (ou remova a linha).`;
      }
      return null;
    case "saude3":
      if (typeof d.saude?.autoriza_medicacao_comum !== "boolean") return "Responda sobre medicação de uso comum.";
      if (typeof d.saude.restricao_atividade !== "boolean") return "Responda se há restrição para atividades físicas.";
      if (d.saude.restricao_atividade && !txt(d.saude.restricao_atividade_descricao)) return "Descreva a restrição para atividades físicas.";
      return null;
  }
  return "Etapa desconhecida.";
}

const NOMES_ETAPAS: Record<string, string> = {
  grupo: "Grupo", pessoais: "Quem vai", contato: "Contato", participacao: "Participação",
  responsavel: "Responsável/contato", saude1: "Saúde e alergias", saude2: "Remédios", saude3: "Cuidados",
};

const ORDEM_ETAPAS = ["grupo", "pessoais", "contato", "participacao", "responsavel", "saude1", "saude2", "saude3"];

export async function salvarEtapa(numero: number, etapa: string, d: DadosEtapa): Promise<Resultado> {
  const atual = await inscricaoComAcesso(numero);
  if (!atual) return { ok: false, erro: "Sem acesso a esta inscrição neste aparelho. Use o link enviado por e-mail." };
  if (atual.status !== "iniciada") return { ok: false, erro: "Esta inscrição já foi enviada." };
  const cfg = await getConfig();
  const erro = validarEtapa(etapa, d, atual, cfg);
  if (erro) return { ok: false, erro };
  const proxima = ORDEM_ETAPAS.indexOf(etapa) + 2;
  const sql = db();

  switch (etapa) {
    case "grupo": {
      // Grupo 1 = membros (nunca visitante); nos Grupos 2 e 3 a pessoa responde
      const visitante = d.grupo === 1 ? false : !!d.visitante;
      await sql`update inscricoes set grupo = ${d.grupo!}, vinculo_grupo2 = ${d.grupo === 2 ? d.vinculo_grupo2! : null},
        vinculo_nome = ${d.grupo === 2 ? txt(d.vinculo_nome) || null : null}, visitante = ${visitante},
        convidado_por = ${visitante ? txt(d.convidado_por) : null} where id = ${atual.id}`;
      break;
    }
    case "pessoais": {
      const cpf = apenasDigitos(d.cpf!);
      const [dup] = await sql<{ numero: number }[]>`
        select numero from inscricoes where cpf = ${cpf} and id <> ${atual.id}
          and status not in ('rejeitada','cancelada') limit 1`;
      if (dup) return { ok: false, erro: `Já existe a inscrição nº ${dup.numero} para este CPF. Consulte na aba Inscritos.` };
      const nome = txt(d.nome, 120).replace(/\s+/g, " ");
      await sql`update inscricoes set nome = ${nome}, nome_busca = ${normalizarNome(nome)}, sexo = ${d.sexo!},
        data_nascimento = ${d.data_nascimento!}, cpf = ${cpf} where id = ${atual.id}`;
      break;
    }
    case "contato":
      await sql`update inscricoes set telefone = ${apenasDigitos(d.telefone!)} where id = ${atual.id}`;
      break;
    case "participacao":
      await sql`update inscricoes set faixa = ${d.faixa!}, gincana = ${d.faixa === "UMP" ? d.gincana! : null},
        transporte = ${d.transporte!} where id = ${atual.id}`;
      break;
    case "responsavel":
      if (ehMenor(atual, cfg)) {
        await sql`update inscricoes set resp_nome = ${txt(d.resp_nome, 120)}, resp_cpf = ${apenasDigitos(d.resp_cpf!)},
          resp_parentesco = ${d.resp_parentesco!}, resp_telefone = ${apenasDigitos(d.resp_telefone!)},
          resp_email = ${txt(d.resp_email, 160).toLowerCase() || null}, emergencia_nome = null, emergencia_telefone = null
          where id = ${atual.id}`;
      } else {
        await sql`update inscricoes set emergencia_nome = ${txt(d.emergencia_nome, 120)},
          emergencia_telefone = ${apenasDigitos(d.emergencia_telefone!)}, resp_nome = null, resp_cpf = null,
          resp_parentesco = null, resp_telefone = null, resp_email = null where id = ${atual.id}`;
      }
      break;
    default: {
      // etapas de saúde: mescla com o que já existe
      const s = d.saude ?? {};
      const limpo: Saude = {
        ...atual.saude,
        ...s,
        plano_nome: s.plano_saude === false ? undefined : s.plano_nome ?? atual.saude.plano_nome,
        alergias_tipos: s.tem_alergia === false ? [] : s.alergias_tipos ?? atual.saude.alergias_tipos,
        alergias_descricao: s.tem_alergia === false ? undefined : s.alergias_descricao ?? atual.saude.alergias_descricao,
        restricao_atividade_descricao: s.restricao_atividade === false ? undefined : s.restricao_atividade_descricao ?? atual.saude.restricao_atividade_descricao,
        medicacoes: s.usa_medicacao === false ? [] : (s.medicacoes ?? atual.saude.medicacoes)?.filter((m) => txt(m.nome)).slice(0, 10),
      };
      await sql`update inscricoes set saude = ${sql.json(limpo)} where id = ${atual.id}`;
    }
  }
  await sql`update inscricoes set etapa = greatest(etapa, ${proxima}), atualizado_em = now() where id = ${atual.id}`;
  return { ok: true };
}

/** Aceite dos termos + envio da inscrição */
export async function concluirInscricao(
  numero: number,
  d: { regras: boolean; autorizacao: boolean; ficha: boolean; assinante_nome: string; assinante_cpf: string },
): Promise<Resultado<{ status: Status }>> {
  const i = await inscricaoComAcesso(numero);
  if (!i) return { ok: false, erro: "Sem acesso a esta inscrição neste aparelho." };
  if (i.status !== "iniciada") return { ok: false, erro: "Esta inscrição já foi enviada." };
  if (i.etapa < ORDEM_ETAPAS.length + 1) return { ok: false, erro: "Complete todas as etapas antes de enviar." };
  if (!d.regras || !d.autorizacao || !d.ficha) return { ok: false, erro: "Marque os três aceites para enviar." };

  const cfg = await getConfig();
  // Revalida tudo com os dados atuais (a pessoa pode ter voltado e mudado algo, ex.: data de nascimento)
  for (const etapa of ORDEM_ETAPAS) {
    const erro = validarEtapa(etapa, { ...(i as unknown as DadosEtapa), cpf: i.cpf ?? "", grupo: i.grupo ?? 0 }, i, cfg);
    if (erro) return { ok: false, erro: `Volte e revise a etapa "${NOMES_ETAPAS[etapa]}": ${erro}` };
  }
  const menor = ehMenor(i, cfg);
  const esperadoCpf = menor ? i.resp_cpf : i.cpf;
  const esperadoNome = menor ? i.resp_nome : i.nome;
  if (apenasDigitos(d.assinante_cpf) !== esperadoCpf)
    return { ok: false, erro: menor ? "O CPF não confere com o do responsável informado." : "O CPF não confere com o seu CPF informado." };
  if (normalizarNome(d.assinante_nome) !== normalizarNome(esperadoNome ?? ""))
    return { ok: false, erro: menor ? "Digite o nome do responsável exatamente como informado." : "Digite seu nome exatamente como informado." };

  const janela = cfg.janelas_grupos.find((j) => j.grupo === i.grupo);
  if (!janela || situacaoJanela(janela) !== "aberta")
    return { ok: false, erro: `As inscrições do Grupo ${i.grupo} não estão abertas hoje.` };
  const lote = loteVigente(cfg);
  if (!lote) return { ok: false, erro: "Não há lote de preço vigente. Fale com a organização." };

  const ev = await evidenciaRequisicao();
  const em = new Date().toISOString();
  const assin = { em, ...ev, nome: esperadoNome!, cpf: esperadoCpf! };
  const aut = textoAutorizacao(i, cfg);
  const aceites = {
    ...i.aceites,
    regras: { ...assin, hash: await sha256(cfg.regras_texto) },
    autorizacao: { ...assin, hash: await sha256([aut.titulo, ...aut.paragrafos].join("\n")) },
    ficha_medica: { ...assin, hash: await sha256(textoDeclaracaoFicha(i, cfg) + JSON.stringify(i.saude)) },
  };
  // Vagas cheias: entra na lista de espera (a organização chama quem couber nos quartos)
  const status: Status =
    (await vagasOcupadas()) >= cfg.vagas
      ? "lista_espera"
      : precisaAutorizacaoViagem(i, cfg) ? "aguardando_documentacao" : "aguardando_aprovacao";
  const valorOnibus = i.transporte === "onibus" ? cfg.valor_onibus : 0;
  const sql = db();
  await sql`update inscricoes set aceites = ${sql.json(aceites)}, status = ${status}, enviada_em = now(),
    lote = ${lote.lote}, valor_inscricao = ${lote.valor}, valor_onibus = ${valorOnibus}, atualizado_em = now()
    where id = ${i.id}`;
  await registrarHistorico(i.id, "inscrito", status === "lista_espera" ? "Formulário enviado (vagas cheias: lista de espera)" : "Formulário enviado",
    `Lote ${lote.lote} · ${formatarReais(lote.valor)}`);

  return { ok: true, status };
}
