/* =========================================================================
   SERVICIO DE CORREO GRATUITO (Brevo / Resend / Modo Pruebas Local)
   Usa fetch nativo de Node.js — cero dependencias externas.
   ========================================================================= */

'use strict';

function buildVerificationEmailHtml(name, code) {
  const safeName = String(name || 'lector')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `
    <div style="background:#080B10;color:#E2E8F0;font-family:Arial,sans-serif;padding:32px 20px;">
      <div style="max-width:480px;margin:0 auto;background:#0F1520;border:1px solid #1E293B;border-radius:16px;padding:28px;">
        <p style="margin:0 0 8px;font-family:monospace;font-size:12px;color:#00F0B5;letter-spacing:1.5px;">
          CRÓNICAS DEL INGENIO
        </p>
        <h1 style="margin:0 0 12px;font-size:22px;color:#FFFFFF;">
          Verifica tu correo, ${safeName}
        </h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#CBD5E1;">
          Usa este código de 6 dígitos para confirmar tu identidad y poder comentar y reaccionar en el blog:
        </p>
        <div style="background:#06090E;border:1px solid #00F0B5;border-radius:12px;padding:18px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#00F0B5;">
          ${code}
        </div>
        <p style="margin:20px 0 0;font-size:12px;color:#94A3B8;">
          Este código expira en <strong>10 minutos</strong>. Si no solicitaste esta cuenta, puedes ignorar este mensaje.
        </p>
      </div>
    </div>
  `;
}

async function sendViaBrevo({ toEmail, toName, code }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.MAIL_FROM;
  const senderName = process.env.MAIL_FROM_NAME || 'Crónicas del Ingenio';

  if (!senderEmail) {
    throw new Error('Falta configurar MAIL_FROM con tu correo verificado en Brevo.');
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: toEmail, name: toName || toEmail }],
      subject: `${code} es tu código de verificación — Crónicas del Ingenio`,
      htmlContent: buildVerificationEmailHtml(toName, code),
      textContent: `Hola ${toName}, tu código de verificación para Crónicas del Ingenio es: ${code}. Expira en 10 minutos.`
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Brevo error (${res.status}): ${errText.slice(0, 180)}`);
  }

  return { delivery: 'brevo' };
}

async function sendViaResend({ toEmail, toName, code }) {
  const apiKey = process.env.RESEND_API_KEY;
  const senderEmail = process.env.MAIL_FROM || 'onboarding@resend.dev';
  const senderName = process.env.MAIL_FROM_NAME || 'Crónicas del Ingenio';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `${senderName} <${senderEmail}>`,
      to: [toEmail],
      subject: `${code} es tu código de verificación — Crónicas del Ingenio`,
      html: buildVerificationEmailHtml(toName, code),
      text: `Hola ${toName}, tu código de verificación para Crónicas del Ingenio es: ${code}. Expira en 10 minutos.`
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend error (${res.status}): ${errText.slice(0, 180)}`);
  }

  return { delivery: 'resend' };
}

async function sendVerificationCode({ toEmail, toName, code }) {
  if (process.env.BREVO_API_KEY) {
    return sendViaBrevo({ toEmail, toName, code });
  }
  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ toEmail, toName, code });
  }

  // Modo pruebas local (sin clave de API configurada)
  console.log('\n======================================================');
  console.log('[CORREO MODO LOCAL — VERIFICACIÓN DE IDENTIDAD]');
  console.log(`Para:   ${toName} <${toEmail}>`);
  console.log(`Código: ${code}  (expira en 10 minutos)`);
  console.log('======================================================\n');

  return { delivery: 'console' };
}

function getMailerMode() {
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.RESEND_API_KEY) return 'resend';
  return 'console';
}

module.exports = {
  sendVerificationCode,
  getMailerMode
};
