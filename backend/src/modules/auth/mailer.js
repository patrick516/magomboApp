// Admin invitation delivery.
// Primary channel: Brevo (transactional email API) — configured with
// BREVO_API_KEY / BREVO_SENDER_NAME / BREVO_SENDER_EMAIL.
// Fallback: plain SMTP when SMTP_HOST is set.
// Otherwise the caller shows the invite details in the dashboard so the
// flow never blocks on email setup.
const nodemailer = require('nodemailer');

async function sendViaBrevo({ to, name, tempPassword, loginUrl }) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return null;

  const senderName = process.env.BREVO_SENDER_NAME || 'Magombo Portal';
  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'no-reply@magombo.local';

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to, name }],
        subject: 'Your Magombo portal login',
        textContent:
          `Hi ${name},\n\n` +
          `Your temporary password is: ${tempPassword}\n\n` +
          `Log in here: ${loginUrl}\n\n` +
          `You'll be asked to choose a new password on your first login.\n`,
        htmlContent: `
          <p>Hi ${name},</p>
          <p>Your temporary password is:</p>
          <p style="font-size:18px"><b>${tempPassword}</b></p>
          <p><a href="${loginUrl}">Log in to the Magombo portal</a></p>
          <p>You'll be asked to choose a new password on your first login.</p>
        `,
      }),
    });
    if (res.ok) return { sent: true };
    const body = await res.text().catch(() => '');
    return { sent: false, reason: `Brevo HTTP ${res.status}: ${body.slice(0, 200)}` };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

async function sendViaSmtp({ to, name, tempPassword, loginUrl }) {
  if (!process.env.SMTP_HOST) return null;
  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER || 'Magombo Portal <no-reply@magombo.local>',
      to,
      subject: 'Your Magombo portal login',
      text:
        `Hi ${name},\n\n` +
        `Your temporary password is: ${tempPassword}\n\n` +
        `Log in here: ${loginUrl}\n\n` +
        `You'll be asked to choose a new password on your first login.\n`,
      html: `
        <p>Hi ${name},</p>
        <p>Your temporary password is:</p>
        <p style="font-size:18px"><b>${tempPassword}</b></p>
        <p><a href="${loginUrl}">Log in to the Magombo portal</a></p>
        <p>You'll be asked to choose a new password on your first login.</p>
      `,
    });
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

async function sendAdminInvite({ to, name, tempPassword, loginUrl }) {
  const args = { to, name, tempPassword, loginUrl };
  const result = (await sendViaBrevo(args)) ?? (await sendViaSmtp(args));
  return result ?? { sent: false, reason: 'No email channel configured' };
}

module.exports = { sendAdminInvite };
