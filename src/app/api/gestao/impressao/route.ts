import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { organizadorAtual, registrarHistorico } from "@/lib/auth";
import { urlBase } from "@/lib/acesso";
import { juntar, pdfAutorizacao, pdfCapa, pdfFichaMedica } from "@/lib/pdf";
import type { Inscricao } from "@/lib/tipos";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const org = await organizadorAtual();
  if (!org) return NextResponse.json({ erro: "Acesso restrito à organização." }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const conjunto = sp.get("conjunto") ?? "confirmadas";
  const docs = sp.getAll("docs");
  const capa = sp.get("capa") === "1";
  const cfg = await getConfig();
  const sql = db();

  const filtro = conjunto.startsWith("quarto:")
    ? sql`i.quarto_id = ${conjunto.slice(7)} and i.status not in ('rejeitada','cancelada','iniciada')`
    : conjunto === "onibus" ? sql`i.status = 'confirmada' and i.transporte = 'onibus'`
    : conjunto === "ativas" ? sql`i.status in ('aguardando_pagamento','confirmada')`
    : sql`i.status = 'confirmada'`;
  const lista = await sql<(Inscricao & { quarto_nome: string | null })[]>`
    select i.*, q.nome quarto_nome from inscricoes i left join quartos q on q.id = i.quarto_id where ${filtro} order by i.nome`;
  if (!lista.length) return NextResponse.json({ erro: "Nenhuma inscrição neste conjunto." }, { status: 404 });

  const base = await urlBase();
  const partes: { bytes: Uint8Array; mime: string }[] = [];
  for (const i of lista) {
    const url = `${base}/inscritos/${i.numero}`;
    if (capa) partes.push({ bytes: await pdfCapa(i, cfg, i.quarto_nome ?? undefined), mime: "application/pdf" });
    if (docs.includes("termo")) partes.push({ bytes: await pdfAutorizacao(i, cfg, url, false), mime: "application/pdf" });
    if (docs.includes("ficha")) partes.push({ bytes: await pdfFichaMedica(i, cfg, url), mime: "application/pdf" });
    if (docs.includes("viagem")) {
      const arquivos = await sql<{ conteudo: Buffer; mime: string }[]>`
        select conteudo, mime from documentos where inscricao_id = ${i.id} and tipo = 'autorizacao_viagem' and status <> 'recusado'
        order by criado_em desc limit 1`;
      for (const a of arquivos) partes.push({ bytes: new Uint8Array(a.conteudo), mime: a.mime });
    }
  }
  const pdf = await juntar(partes);
  await registrarHistorico(null, org.email, "Lote de impressão gerado", `${conjunto} · ${lista.length} acampantes · ${docs.join(",")}`);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="impressao-${conjunto.replace(/[^a-z0-9]/gi, "-")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
