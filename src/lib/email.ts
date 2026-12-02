import "server-only";

type Anexo = { filename: string; content: Buffer };

/**
 * Envia e-mail pelo Resend (plano gratuito: 100/dia). Sem RESEND_API_KEY, apenas registra no log —
 * útil em desenvolvimento. Falhas de e-mail nunca quebram o fluxo da inscrição.
 */
export async function enviarEmail(para: string, assunto: string, html: string, anexos: Anexo[] = []) {
  const chave = process.env.RESEND_API_KEY;
  const de = process.env.EMAIL_REMETENTE ?? "Acampamento Juv IPBSB <onboarding@resend.dev>";
  if (!chave) {
    console.log(`[email simulado] para=${para} assunto="${assunto}"\n${html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600)}`);
    return { ok: true, simulado: true };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: de,
        to: [para],
        subject: assunto,
        html,
        attachments: anexos.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
      }),
    });
    if (!r.ok) console.error("Falha no envio de e-mail", r.status, await r.text());
    return { ok: r.ok, simulado: false };
  } catch (e) {
    console.error("Falha no envio de e-mail", e);
    return { ok: false, simulado: false };
  }
}

export function layoutEmail(titulo: string, corpo: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#14532d;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0;font-weight:bold">Acampamento de Verão · Juv IPBSB</div>
    <div style="background:#fff;padding:20px;border-radius:0 0 12px 12px;line-height:1.55">
      <h2 style="margin-top:0;font-size:20px">${titulo}</h2>${corpo}
    </div>
    <p style="font-size:12px;color:#6b7280;margin-top:12px">Você recebeu este e-mail por causa de uma inscrição no Acampamento de Verão da Juventude IPBSB.</p>
  </div></body></html>`;
}

export function botaoEmail(href: string, texto: string) {
  return `<p><a href="${href}" style="display:inline-block;background:#14532d;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${texto}</a></p>`;
}
