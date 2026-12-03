import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

type Anexo = { filename: string; content: Buffer };

let transporte: Transporter | null = null;
function gmail() {
  const user = process.env.GMAIL_USUARIO;
  const pass = process.env.GMAIL_SENHA_APP?.replace(/\s/g, ""); // a senha de app vem em blocos com espaços
  if (!user || !pass) return null;
  transporte ??= nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  return { transporte, user };
}

/**
 * Envia e-mail pelo Gmail da Juventude (senha de app; até ~500 por dia, de graça).
 * Sem GMAIL_USUARIO/GMAIL_SENHA_APP, só registra no log. Falha de e-mail nunca quebra o fluxo.
 */
export async function enviarEmail(para: string, assunto: string, html: string, anexos: Anexo[] = []) {
  const g = gmail();
  if (!g) {
    console.log(`[email simulado] para=${para} assunto="${assunto}"\n${html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600)}`);
    return { ok: true, simulado: true };
  }
  try {
    await g.transporte.sendMail({
      from: `"${process.env.EMAIL_NOME_REMETENTE ?? "Acampamento Juv IPBSB"}" <${g.user}>`,
      to: para,
      subject: assunto,
      html,
      attachments: anexos.map((a) => ({ filename: a.filename, content: a.content })),
    });
    return { ok: true, simulado: false };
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
