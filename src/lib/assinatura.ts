import "server-only";
import { normalizarNome } from "./regras";

export type VerificacaoAssinatura = {
  assinado: boolean;
  govbr: boolean;
  nomeConfere: boolean;
  resumo: string;
};

/**
 * Checagem automática (triagem) de PDF assinado no gov.br:
 * procura as assinaturas PAdES (/ByteRange + /Contents) e lê os certificados embutidos
 * para ver se a cadeia é do gov.br e se o nome do responsável aparece no certificado.
 * Não substitui a validação oficial em validar.iti.gov.br, que a organização pode fazer em 1 clique.
 */
export function verificarPdfAssinado(bytes: Uint8Array, nomeEsperado: string | null): VerificacaoAssinatura {
  const texto = Buffer.from(bytes).toString("latin1");
  if (!texto.startsWith("%PDF")) return { assinado: false, govbr: false, nomeConfere: false, resumo: "O arquivo não é um PDF." };
  const temByteRange = texto.includes("/ByteRange");
  const blocos = [...texto.matchAll(/\/Contents\s*<([0-9A-Fa-f\s]{200,})>/g)].map((m) =>
    Buffer.from(m[1].replace(/\s/g, ""), "hex").toString("latin1"),
  );
  if (!temByteRange || blocos.length === 0)
    return { assinado: false, govbr: false, nomeConfere: false, resumo: "Nenhuma assinatura digital encontrada no PDF." };

  const certs = normalizarNome(blocos.join(" "));
  const govbr = /gov-?br|governo federal/.test(certs);
  const alvo = nomeEsperado ? normalizarNome(nomeEsperado) : "";
  const nomeConfere = !!alvo && certs.includes(alvo);
  // nome de quem assinou (pessoa física no certificado gov.br), para a organização conferir
  const ignorar = /\b(AC|AUTORIDADE|CERTIFICADORA|BRASIL|GOVERNO|FEDERAL|INSTITUTO|ICP|RAIZ|SERPRO|ITI)\b/;
  const assinantes = [...new Set(blocos.flatMap((b) =>
    [...b.matchAll(/[A-ZÀ-Ú][A-ZÀ-Ú]+(?: [A-ZÀ-Ú]+){1,8}/g)].map((m) => m[0].trim())
      .filter((n) => n.length >= 8 && n.length <= 70 && !ignorar.test(n))))];
  const partes = [
    `${blocos.length} assinatura(s) digital(is) encontrada(s)`,
    govbr ? "certificado do gov.br" : "certificado não identificado como gov.br",
    ...(assinantes.length ? [`assinado por ${assinantes.join(", ")}`] : []),
    nomeConfere ? "nome do responsável confere" : "⚠ nome do responsável não encontrado no certificado",
  ];
  return { assinado: true, govbr, nomeConfere, resumo: partes.join(" · ") };
}

export function tipoArquivo(bytes: Uint8Array): "application/pdf" | "image/png" | "image/jpeg" | null {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
