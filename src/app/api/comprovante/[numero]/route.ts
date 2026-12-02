import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { codigoConfere } from "@/lib/codigo";
import { pdfRecibo } from "@/lib/pdf";
import type { Inscricao } from "@/lib/tipos";

/** Comprovante de inscrição aberto pelo link enviado no WhatsApp */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/comprovante/[numero]">) {
  const numero = Number((await ctx.params).numero);
  if (!numero || !codigoConfere(numero, req.nextUrl.searchParams.get("c")))
    return NextResponse.json({ erro: "Link inválido." }, { status: 404 });
  const [i] = await db()<Inscricao[]>`select * from inscricoes where numero = ${numero}`;
  if (!i || i.status !== "confirmada") return NextResponse.json({ erro: "Inscrição não confirmada." }, { status: 404 });
  const bytes = await pdfRecibo(i, await getConfig());
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="comprovante-inscricao-${numero}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
