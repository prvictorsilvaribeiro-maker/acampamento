import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { organizadorAtual, registrarHistorico } from "@/lib/auth";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/gestao/documento/[id]">) {
  const org = await organizadorAtual();
  if (!org) return NextResponse.json({ erro: "Acesso restrito à organização." }, { status: 401 });
  const { id } = await ctx.params;
  const [d] = await db()<{ inscricao_id: string; nome_arquivo: string; mime: string; conteudo: Buffer }[]>`
    select inscricao_id, nome_arquivo, mime, conteudo from documentos where id = ${id}`;
  if (!d) return NextResponse.json({ erro: "Documento não encontrado." }, { status: 404 });
  await registrarHistorico(d.inscricao_id, org.email, "Documento aberto", d.nome_arquivo);
  return new NextResponse(new Uint8Array(d.conteudo), {
    headers: {
      "Content-Type": d.mime,
      "Content-Disposition": `inline; filename="${d.nome_arquivo.replace(/[^\w.\-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
