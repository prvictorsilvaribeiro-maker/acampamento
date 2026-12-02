// Cria a configuração inicial do evento e o primeiro administrador.
// Uso: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_SENHA=... ADMIN_NOME=... node scripts/seed.mjs
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Defina DATABASE_URL");
const local = url.includes("localhost") || url.includes("127.0.0.1");
const sql = postgres(url, { prepare: false, ssl: local ? false : "require" });

if (process.argv.includes("--schema")) {
  const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
  await sql.unsafe(schema);
  console.log("Schema aplicado.");
}

// Datas de 2027 ESPELHANDO o calendário de 2026 — ajuste em Gestão > Configuração.
const janelas = [
  { grupo: 1, abertura: "2026-12-22", fechamento: "2027-01-11" },
  { grupo: 2, abertura: "2027-01-12", fechamento: "2027-01-25" },
  { grupo: 3, abertura: "2027-01-26", fechamento: "2027-02-01" },
];
const lotes = [
  { ate: "2027-01-11", valor: 450 },
  { ate: "2027-01-25", valor: 460 },
  { ate: "2027-02-01", valor: 470 },
];
const regras = `1. A ida ao acampamento acontece no primeiro dia do evento. Não é permitido ir apenas para passar o dia ou para visitação.
2. A inscrição só é efetivada com o pagamento dentro do prazo informado.
3. Respeite os horários da programação, de silêncio e de refeições.
4. É proibido o uso de bebidas alcoólicas, cigarros e qualquer substância ilícita.
5. Rapazes e moças ficam em alojamentos separados; não é permitido entrar no alojamento do sexo oposto.
6. Zele pelo patrimônio do local; danos serão cobrados do responsável.
7. Siga as orientações dos conselheiros e da organização.
(Substitua este texto pelas regras oficiais em Gestão > Configuração.)`;

await sql`
  insert into configuracao (id, nome_evento, local_evento, data_inicio, data_fim, vagas, valor_onibus,
                            janelas_grupos, lotes, prazo_pagamento_dias, regras_texto)
  values (1, 'Acampamento de Verão 2027 - Juv IPBSB', 'Gileade', '2027-02-05', '2027-02-09', 200, 50,
          ${sql.json(janelas)}, ${sql.json(lotes)}, 5, ${regras})
  on conflict (id) do nothing`;
console.log("Configuração OK.");

const { ADMIN_EMAIL, ADMIN_SENHA, ADMIN_NOME } = process.env;
if (ADMIN_EMAIL && ADMIN_SENHA) {
  const hash = await bcrypt.hash(ADMIN_SENHA, 10);
  await sql`
    insert into organizadores (nome, email, senha_hash, papel)
    values (${ADMIN_NOME ?? "Administrador"}, ${ADMIN_EMAIL.toLowerCase()}, ${hash}, 'admin')
    on conflict (email) do update set senha_hash = excluded.senha_hash, papel = 'admin', ativo = true`;
  console.log(`Administrador ${ADMIN_EMAIL} pronto.`);
}
await sql.end();
