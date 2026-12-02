import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { gravarCookieAcesso, tokenConfere } from "@/lib/acesso";

/** Link enviado por e-mail: valida o token, grava o cookie neste aparelho e abre a inscrição */
export async function GET(req: NextRequest) {
  const numero = Number(req.nextUrl.searchParams.get("n"));
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const [i] = numero
    ? await db()<{ token_hash: string; status: string }[]>`select token_hash, status from inscricoes where numero = ${numero}`
    : [];
  if (!i || !tokenConfere(token, i.token_hash)) {
    return NextResponse.redirect(new URL(`/inscritos?erro=link`, req.url));
  }
  await gravarCookieAcesso(numero, token);
  const destino = i.status === "iniciada" ? `/inscricao?n=${numero}` : `/inscritos/${numero}`;
  return NextResponse.redirect(new URL(destino, req.url));
}
