import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Código curto que libera o comprovante de inscrição por link (sem cookie), para mandar no WhatsApp */
export function codigoComprovante(numero: number) {
  const s = process.env.SESSION_SECRET ?? "";
  return createHmac("sha256", s).update(`comprovante:${numero}`).digest("base64url").slice(0, 16);
}

export function codigoConfere(numero: number, codigo: string | null) {
  if (!codigo) return false;
  const a = Buffer.from(codigoComprovante(numero));
  const b = Buffer.from(codigo);
  return a.length === b.length && timingSafeEqual(a, b);
}
