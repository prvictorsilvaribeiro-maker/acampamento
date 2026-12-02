import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";

export type Organizador = { id: string; nome: string; email: string; papel: "admin" | "organizador" };

const COOKIE = "gestao_sessao";

function chave() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente ou curta (mínimo 32 caracteres)");
  return new TextEncoder().encode(s);
}

export async function criarSessao(org: Organizador) {
  const jwt = await new SignJWT({ sub: org.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(chave());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
    path: "/",
  });
}

export async function encerrarSessao() {
  (await cookies()).delete(COOKIE);
}

export async function organizadorAtual(): Promise<Organizador | null> {
  const jwt = (await cookies()).get(COOKIE)?.value;
  if (!jwt) return null;
  try {
    const { payload } = await jwtVerify(jwt, chave());
    const [o] = await db()<Organizador[]>`
      select id, nome, email, papel from organizadores where id = ${payload.sub as string} and ativo`;
    return o ?? null;
  } catch {
    return null;
  }
}

/** Use no topo de páginas e ações da Gestão */
export async function exigirOrganizador(papel?: "admin"): Promise<Organizador> {
  const o = await organizadorAtual();
  if (!o) redirect("/gestao/login");
  if (papel === "admin" && o.papel !== "admin") redirect("/gestao");
  return o;
}

export async function registrarHistorico(inscricaoId: string | null, autor: string, acao: string, detalhe?: string) {
  await db()`insert into historico (inscricao_id, autor, acao, detalhe) values (${inscricaoId}, ${autor}, ${acao}, ${detalhe ?? null})`;
}
