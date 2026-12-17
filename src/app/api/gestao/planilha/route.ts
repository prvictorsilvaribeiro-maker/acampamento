import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { organizadorAtual, registrarHistorico } from "@/lib/auth";
import {
  ehMenor, formatarCpf, formatarData, formatarDataHora, formatarTelefone, idadeNoAcampamento,
  precisaAutorizacaoViagem, valorTotal,
} from "@/lib/regras";
import { STATUS_LABEL, TRANSPORTE_LABEL, VINCULOS_GRUPO2, type Inscricao } from "@/lib/tipos";

type Linha = Inscricao & { quarto_nome: string | null; quarto_conselheiro: string | null; viagem_status: string | null };

export async function GET(req: NextRequest) {
  const org = await organizadorAtual();
  if (!org) return NextResponse.json({ erro: "Acesso restrito à organização." }, { status: 401 });
  const incluir = req.nextUrl.searchParams.get("incluir") ?? "ativas";
  const cfg = await getConfig();
  const sql = db();
  const filtro =
    incluir === "confirmadas" ? sql`where i.status = 'confirmada'`
    : incluir === "todas" ? sql``
    : sql`where i.status not in ('iniciada','rejeitada','cancelada')`;
  const linhas = await sql<Linha[]>`
    select i.*, q.nome quarto_nome, q.conselheiro quarto_conselheiro,
      (select d.status from documentos d where d.inscricao_id = i.id and d.tipo = 'autorizacao_viagem' order by d.criado_em desc limit 1) viagem_status
    from inscricoes i left join quartos q on q.id = i.quarto_id ${filtro}
    order by i.nome nulls last`;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Inscrições Acampamento Juv IPBSB";
  const aba = (nome: string, colunas: { header: string; key: string; width?: number }[], dados: Record<string, unknown>[]) => {
    const ws = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = colunas.map((c) => ({ ...c, width: c.width ?? 18 }));
    ws.addRows(dados);
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14532D" } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colunas.length } };
  };
  const contato = (i: Linha) => (ehMenor(i, cfg)
    ? { nome: `${i.resp_nome ?? ""} (${i.resp_parentesco ?? ""})`, tel: formatarTelefone(i.resp_telefone) }
    : { nome: i.emergencia_nome ?? "", tel: formatarTelefone(i.emergencia_telefone) });

  aba("Inscrições", [
    { header: "Nº", key: "numero", width: 8 }, { header: "Status", key: "status" }, { header: "Nome", key: "nome", width: 32 },
    { header: "CPF", key: "cpf", width: 16 }, { header: "Nascimento", key: "nasc", width: 12 }, { header: "Idade", key: "idade", width: 7 },
    { header: "Sexo", key: "sexo", width: 6 }, { header: "Faixa", key: "faixa", width: 12 }, { header: "Grupo", key: "grupo", width: 7 },
    { header: "Vínculo G2", key: "vinculo", width: 30 }, { header: "Visitante / convidado por", key: "visitante", width: 24 },
    { header: "WhatsApp", key: "tel", width: 16 }, { header: "E-mail", key: "email", width: 28 },
    { header: "Transporte", key: "transporte", width: 12 }, { header: "Gincanas", key: "gincana", width: 9 },
    { header: "Responsável/Contato", key: "contato", width: 30 }, { header: "Tel. responsável/contato", key: "contato_tel", width: 18 },
    { header: "Quarto", key: "quarto" }, { header: "Enviada em", key: "enviada", width: 16 },
  ], linhas.map((i) => ({
    numero: i.numero, status: STATUS_LABEL[i.status], nome: i.nome, cpf: formatarCpf(i.cpf), nasc: formatarData(i.data_nascimento),
    idade: idadeNoAcampamento(i.data_nascimento, cfg), sexo: i.sexo, faixa: i.faixa, grupo: i.grupo,
    vinculo: i.grupo === 2 ? `${VINCULOS_GRUPO2[i.vinculo_grupo2 ?? ""] ?? ""} ${i.vinculo_nome ?? ""}` : "",
    visitante: i.visitante ? `Sim — ${i.convidado_por ?? ""}` : "Não", tel: formatarTelefone(i.telefone), email: i.email,
    transporte: i.transporte ? TRANSPORTE_LABEL[i.transporte] : "", gincana: i.faixa === "UMP" ? (i.gincana ? "Sim" : "Não") : "",
    contato: contato(i).nome, contato_tel: contato(i).tel, quarto: i.quarto_nome, enviada: formatarDataHora(i.enviada_em),
  })));

  aba("Ônibus", [
    { header: "Nome", key: "nome", width: 32 }, { header: "Idade", key: "idade", width: 7 }, { header: "Documento (CPF)", key: "cpf", width: 16 },
    { header: "Responsável/Contato", key: "contato", width: 30 }, { header: "Telefone", key: "tel", width: 18 },
    { header: "Autorização de viagem", key: "aut", width: 26 }, { header: "Status inscrição", key: "status", width: 20 },
    { header: "Embarque ida ✓", key: "ida", width: 14 }, { header: "Embarque volta ✓", key: "volta", width: 14 },
  ], linhas.filter((i) => i.transporte === "onibus").map((i) => ({
    nome: i.nome, idade: idadeNoAcampamento(i.data_nascimento, cfg), cpf: formatarCpf(i.cpf),
    contato: contato(i).nome, tel: contato(i).tel,
    aut: precisaAutorizacaoViagem(i, cfg) ? (i.viagem_status === "aprovado" ? "OK (gov.br)" : i.viagem_status ? `Enviada — ${i.viagem_status}` : "FALTANDO") : "Não exigida — conferir documento com foto",
    status: STATUS_LABEL[i.status], ida: "", volta: "",
  })));

  aba("Quartos", [
    { header: "Quarto", key: "quarto", width: 18 }, { header: "Conselheiro(a)", key: "cons", width: 24 }, { header: "Nome", key: "nome", width: 32 },
    { header: "Sexo", key: "sexo", width: 6 }, { header: "Idade", key: "idade", width: 7 }, { header: "Faixa", key: "faixa", width: 12 },
  ], [...linhas].sort((a, b) => (a.quarto_nome ?? "~").localeCompare(b.quarto_nome ?? "~")).map((i) => ({
    quarto: i.quarto_nome ?? "SEM QUARTO", cons: i.quarto_conselheiro, nome: i.nome, sexo: i.sexo,
    idade: idadeNoAcampamento(i.data_nascimento, cfg), faixa: i.faixa,
  })));

  aba("Saúde", [
    { header: "Nome", key: "nome", width: 30 }, { header: "Idade", key: "idade", width: 7 }, { header: "Quarto", key: "quarto" },
    { header: "Plano de saúde", key: "plano", width: 22 },
    { header: "Alergias", key: "alergias", width: 40 }, { header: "Medicações", key: "med", width: 40 }, { header: "Condições", key: "cond", width: 30 },
    { header: "Medicação comum", key: "comum", width: 14 }, { header: "Restrição atividade física", key: "ativ", width: 30 }, { header: "Observações", key: "obs", width: 30 },
    { header: "Contato emergência", key: "contato", width: 28 }, { header: "Telefone", key: "tel", width: 16 },
  ], linhas.map((i) => {
    const s = i.saude ?? {};
    return {
      nome: i.nome, idade: idadeNoAcampamento(i.data_nascimento, cfg), quarto: i.quarto_nome,
      plano: s.plano_saude ? `${s.plano_nome ?? ""} ${s.plano_carteirinha ?? ""}` : "Não",
      alergias: s.tem_alergia ? `${(s.alergias_tipos ?? []).join(", ")} — ${s.alergias_descricao ?? ""}` : "",
      med: s.usa_medicacao ? (s.medicacoes ?? []).map((m) => `${m.nome} ${m.dose} ${m.horario}`).join("; ") : "",
      cond: [...(s.condicoes ?? []).filter((c) => c !== "Outra"), s.condicoes_outras].filter(Boolean).join(", "),
      comum: s.autoriza_medicacao_comum ? "Autoriza" : "NÃO", ativ: s.restricao_atividade ? s.restricao_atividade_descricao : "", obs: s.observacoes, contato: contato(i).nome, tel: contato(i).tel,
    };
  }));

  aba("Cozinha", [
    { header: "Nome", key: "nome", width: 30 }, { header: "Restrição alimentar", key: "rest", width: 30 }, { header: "Alergia alimentar", key: "alerg", width: 40 },
  ], linhas.filter((i) => (i.saude?.restricoes_alimentares?.length ?? 0) > 0 || i.saude?.alergias_tipos?.includes("Alimentos")).map((i) => ({
    nome: i.nome,
    rest: [...(i.saude.restricoes_alimentares ?? []).filter((c) => c !== "Outra"), i.saude.restricoes_outras].filter(Boolean).join(", "),
    alerg: i.saude.alergias_tipos?.includes("Alimentos") ? i.saude.alergias_descricao : "",
  })));

  const temPag = (await sql<{ ok: boolean }[]>`select to_regclass('public.pagamentos') is not null ok`)[0].ok;
  const pagos = new Map((temPag
    ? await sql<{ inscricao_id: string; pago: number; n: number }[]>`
        select inscricao_id, sum(valor)::float pago, count(*)::int n from pagamentos group by inscricao_id`
    : []).map((p) => [p.inscricao_id, p]));
  aba("Pagamentos", [
    { header: "Nº", key: "numero", width: 8 }, { header: "Nome", key: "nome", width: 30 }, { header: "Status", key: "status", width: 20 },
    { header: "Lote", key: "lote", width: 6 }, { header: "Inscrição (R$)", key: "insc", width: 13 }, { header: "Ônibus (R$)", key: "onibus", width: 12 },
    { header: "Ajuste (R$)", key: "ajuste", width: 12 }, { header: "Total (R$)", key: "total", width: 12 },
    { header: "Pago (R$)", key: "valor_pago", width: 12 }, { header: "Falta (R$)", key: "falta", width: 12 }, { header: "% pago", key: "pct", width: 8 },
    { header: "Parcelas", key: "parcelas", width: 9 },
    { header: "Aprovada em", key: "aprov", width: 16 }, { header: "Confirmada em", key: "pago", width: 16 },
    { header: "Confirmado por", key: "por", width: 24 },
  ], linhas.filter((i) => i.enviada_em).map((i) => ({
    numero: i.numero, nome: i.nome, status: STATUS_LABEL[i.status], lote: i.lote, insc: i.valor_inscricao, onibus: i.valor_onibus,
    ajuste: i.valor_ajuste, total: valorTotal(i),
    valor_pago: pagos.get(i.id)?.pago ?? 0, falta: Math.max(0, valorTotal(i) - (pagos.get(i.id)?.pago ?? 0)),
    pct: valorTotal(i) > 0 ? `${Math.min(100, Math.round(((pagos.get(i.id)?.pago ?? 0) / valorTotal(i)) * 100))}%` : "",
    parcelas: pagos.get(i.id)?.n ?? 0,
    aprov: formatarDataHora(i.aprovada_em),
    pago: formatarDataHora(i.pagamento_confirmado_em), por: i.pagamento_confirmado_por,
  })));

  const buffer = await wb.xlsx.writeBuffer();
  await registrarHistorico(null, org.email, "Planilha exportada", incluir);
  const data = new Date().toISOString().slice(0, 10);
  return new NextResponse(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="acampamento-inscricoes-${data}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
