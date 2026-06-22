import { logger } from '@/lib/logger';

export type SendEmailOptions = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/** Sends email via SMTP when configured; otherwise logs for dev. */
export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || 'noreply@trafficflow.ai';

  if (!host || !user || !pass) {
    logger.info('email_skipped_no_smtp', { to: options.to, subject: options.subject });
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n--- EMAIL (dev) ---\nTo: ${options.to}\nSubject: ${options.subject}\n${options.text}\n---\n`);
    }
    return false;
  }

  try {
    const nodemailer = await import('nodemailer');
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    await transport.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html || options.text.replace(/\n/g, '<br>'),
    });
    return true;
  } catch (err) {
    logger.error('email_send_failed', { to: options.to, error: String(err) });
    return false;
  }
}
