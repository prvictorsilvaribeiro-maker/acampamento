import "server-only";
import postgres from "postgres";

declare global {
  var __sql: ReturnType<typeof postgres> | undefined;
}

/** Conexão Postgres (Supabase ou local). Criada na primeira chamada. */
export function db() {
  if (globalThis.__sql) return globalThis.__sql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  const local = url.includes("localhost") || url.includes("127.0.0.1");
  globalThis.__sql = postgres(url, {
    // O pooler do Supabase (modo transação) não aceita prepared statements
    prepare: false,
    max: 5,
    idle_timeout: 20,
    ssl: local ? false : "require",
    types: {
      // numeric -> number (valores em reais)
      numeric: { to: 1700, from: [1700], serialize: (v: number) => String(v), parse: (v: string) => Number(v) },
      // date -> 'AAAA-MM-DD' (evita fuso horário)
      date: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v },
    },
  });
  return globalThis.__sql;
}
