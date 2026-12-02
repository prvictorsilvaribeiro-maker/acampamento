import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { inscricaoComAcesso, urlBase } from "@/lib/acesso";
import { organizadorAtual } from "@/lib/auth";
import { pdfAutorizacao, pdfFichaMedica, pdfRecibo, pdfTermoViagem } from "@/lib/pdf";
import type { Inscricao } from "@/lib/tipos";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/inscricao/[numero]/pdf/[tipo]">) {
  const { numero: n, tipo } = await ctx.params;
  const numero = Number(n);
  let i: Inscricao | null = await inscricaoComAcesso(numero);
  if (!i && (await organizadorAtual())) {
    [i] = await db()<Inscricao[]>`select * from inscricoes where numero = ${numero}`;
  }
  if (!i) return NextResponse.json({ erro: "Sem acesso a esta inscrição." }, { status: 403 });

  const cfg = await getConfig();
  const url = `${await urlBase()}/inscritos/${i.numero}`;
  let bytes: Uint8Array;
  let nome: string;
  const slug = (i.nome ?? "acampante").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  switch (tipo) {
    case "autorizacao":
      bytes = await pdfAutorizacao(i, cfg, url);
      nome = `termo-${slug}.pdf`;
      break;
    case "ficha":
      bytes = await pdfFichaMedica(i, cfg, url);
      nome = `ficha-${slug}.pdf`;
      break;
    case "viagem":
      if (!i.resp_nome) return NextResponse.json({ erro: "Responsável não informado." }, { status: 400 });
      if (!i.viagem?.resp_rg) return NextResponse.json({ erro: "Preencha antes os dados da autorização de viagem na página da inscrição." }, { status: 400 });
      bytes = await pdfTermoViagem(i, cfg);
      nome = `autorizacao-viagem-${slug}.pdf`;
      break;
    case "recibo":
      if (i.status !== "confirmada") return NextResponse.json({ erro: "Inscrição ainda não confirmada." }, { status: 400 });
      bytes = await pdfRecibo(i, cfg);
      nome = `comprovante-${slug}.pdf`;
      break;
    default:
      return NextResponse.json({ erro: "Documento inválido." }, { status: 404 });
  }
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${tipo === "viagem" ? "attachment" : "inline"}; filename="${nome}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
