import "server-only";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import type { Inscricao } from "./tipos";

// Sem cadastro: cada inscrição tem um token secreto. Ele fica num cookie deste navegador
// e vai no link enviado por e-mail. No banco guardamos só o hash.

const NOME_COOKIE = (numero: number) => `insc_${numero}`;
const MAX_AGE = 60 * 60 * 24 * 120; // 120 dias

export function novoToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function gravarCookieAcesso(numero: number, token: string) {
  (await cookies()).set(NOME_COOKIE(numero), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export function tokenConfere(token: string | undefined, hash: string) {
  if (!token) return false;
  const a = Buffer.from(hashToken(token));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Retorna a inscrição se este navegador tem o token dela; senão null */
export async function inscricaoComAcesso(numero: number): Promise<Inscricao | null> {
  const token = (await cookies()).get(NOME_COOKIE(numero))?.value;
  if (!token) return null;
  const [i] = await db()<(Inscricao & { token_hash: string })[]>`select * from inscricoes where numero = ${numero}`;
  if (!i || !tokenConfere(token, i.token_hash)) return null;
  return i;
}

export async function inscricaoPorIdComAcesso(id: string): Promise<Inscricao | null> {
  const [r] = await db()<{ numero: number }[]>`select numero from inscricoes where id = ${id}`;
  return r ? inscricaoComAcesso(r.numero) : null;
}

/** Números das inscrições acessíveis neste navegador (para "Minhas inscrições") */
export async function numerosNoNavegador(): Promise<number[]> {
  return (await cookies())
    .getAll()
    .filter((c) => /^insc_\d+$/.test(c.name))
    .map((c) => Number(c.name.slice(5)));
}

export async function evidenciaRequisicao() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "desconhecido";
  return { ip, user_agent: (h.get("user-agent") ?? "").slice(0, 300) };
}

export async function urlBase() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
