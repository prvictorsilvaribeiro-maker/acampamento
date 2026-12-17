import "server-only";

/** Tenta achar valor e data num comprovante PIX em PDF (texto). Imagens não são lidas (sem OCR). */
export async function lerComprovante(bytes: Uint8Array): Promise<{ valor: number | null; data: string | null }> {
  let texto = "";
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes.slice());
    texto = (await extractText(pdf, { mergePages: true })).text as string;
  } catch {
    return { valor: null, data: null };
  }
  texto = texto.replace(/\s+/g, " ");
  const valores = [...texto.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/gi)].map((m) => ({
    pos: m.index ?? 0,
    v: Number(m[1].replace(/\./g, "").replace(",", ".")),
  })).filter((x) => x.v > 0);
  let valor: number | null = null;
  if (valores.length) {
    // prefere o valor logo depois da palavra "valor"; senão o que mais se repete; senão o primeiro
    const rotulo = [...texto.matchAll(/valor/gi)].map((m) => m.index ?? 0);
    const perto = valores.find((x) => rotulo.some((r) => x.pos > r && x.pos - r < 40));
    if (perto) valor = perto.v;
    else {
      const freq = new Map<number, number>();
      valores.forEach((x) => freq.set(x.v, (freq.get(x.v) ?? 0) + 1));
      valor = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
  }
  const d = texto.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  const data = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
  return { valor, data };
}
