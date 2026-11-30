import nodemailer from 'nodemailer';

const { SMTP_HOST, SMTP_PORT = '587', SMTP_USER, SMTP_PASS, SMTP_FROM, CORREO_SCRIPT_URL, CORREO_SCRIPT_CLAVE } = process.env;

// En Render (plan gratis) el SMTP está bloqueado: ahí los correos salen por un Google Apps Script (petición HTTPS).
const usarScript = Boolean(CORREO_SCRIPT_URL && CORREO_SCRIPT_CLAVE);

// Si no hay SMTP configurado, los correos se omiten (y los enlaces importantes se imprimen en consola).
export const correoActivo = usarScript || Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transporte = !usarScript && correoActivo
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS }
    })
  : null;

const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function enviarCorreo(para, asunto, texto, enlace) {
  if (!correoActivo) return false;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1e293b">
      <h2 style="color:#172033">RENTA<span style="color:#f59e0b">TEK</span></h2>
      <p style="font-size:15px;line-height:1.5">${escapar(texto).replace(/\n/g, '<br>')}</p>
      ${enlace ? `<p><a href="${escapar(enlace)}" style="display:inline-block;padding:12px 20px;background:#f59e0b;color:#172033;border-radius:8px;text-decoration:none;font-weight:bold">Abrir Rentatek</a></p>` : ''}
      <p style="color:#94a3b8;font-size:12px">Recibes este correo porque tienes una cuenta en Rentatek.</p>
    </div>`;
  const textoPlano = texto + (enlace ? `

${enlace}` : '');
  if (usarScript) return enviarPorScript(para, asunto, textoPlano, html);
  try {
    await transporte.sendMail({ from: SMTP_FROM || SMTP_USER, to: para, subject: asunto, text: texto + (enlace ? `\n\n${enlace}` : ''), html });
    return true;
  } catch (e) {
    console.error('No se pudo enviar el correo:', e.message);
    return false;
  }
}

async function enviarPorScript(para, asunto, texto, html) {
  try {
    const r = await fetch(CORREO_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clave: CORREO_SCRIPT_CLAVE, para, asunto, texto, html })
    });
    const respuesta = await r.text();
    if (!respuesta.includes('"ok":true')) throw new Error(respuesta.slice(0, 200));
    return true;
  } catch (e) {
    console.error('No se pudo enviar el correo (Apps Script):', e.message);
    return false;
  }
}
