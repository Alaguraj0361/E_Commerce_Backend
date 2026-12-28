import nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport/index.js';
import { ENV } from './env.js';

const smtpHost = (ENV.SMTP_HOST || 'smtp.gmail.com').trim();
const primaryPort = ENV.SMTP_PORT || 465;
const fallbackPort = primaryPort === 465 ? 587 : 465;
const smtpUser = (ENV.SMTP_USER || '').trim();
const smtpPass = (ENV.SMTP_PASSWORD || '').replace(/\s+/g, '');
const brevoApiKey = (ENV.BREVO_API_KEY || '').trim();
const resendApiKey = (ENV.RESEND_API_KEY || '').trim();
const fromEmail = (ENV.EMAIL_FROM || smtpUser || 'nalmarafashion@gmail.com').trim();

// HTTPS Email Transport #1: Brevo REST API (Port 443 - works on Render Free Tier!)
const sendViaBrevoHttp = async (options: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<boolean> => {
  if (!brevoApiKey) return false;
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'NALMARA FASHION', email: fromEmail },
        to: [{ email: options.to }],
        subject: options.subject,
        htmlContent: options.html || `<p>${options.text || ''}</p>`,
        textContent: options.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`[Email Error:BrevoHTTP ${res.status}] To: ${options.to} |`, errText);
      return false;
    }

    const data: any = await res.json().catch(() => ({}));
    console.log(
      `[Email Sent:BrevoHTTP] To: ${options.to} | Subject: ${options.subject} | MessageId: ${data?.messageId || 'ok'}`
    );
    return true;
  } catch (error: any) {
    console.error(`[Email Error:BrevoHTTP] Failed to send to ${options.to}:`, error?.message || error);
    return false;
  }
};

// HTTPS Email Transport #2: Resend REST API (Port 443 - works on Render Free Tier!)
const sendViaResendHttp = async (options: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<boolean> => {
  if (!resendApiKey) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `NALMARA FASHION <${fromEmail}>`,
        to: [options.to],
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`[Email Error:ResendHTTP ${res.status}] To: ${options.to} |`, errText);
      return false;
    }

    const data: any = await res.json().catch(() => ({}));
    console.log(
      `[Email Sent:ResendHTTP] To: ${options.to} | Subject: ${options.subject} | Id: ${data?.id || 'ok'}`
    );
    return true;
  } catch (error: any) {
    console.error(`[Email Error:ResendHTTP] Failed to send to ${options.to}:`, error?.message || error);
    return false;
  }
};

const buildTransportOptions = (port: number): SMTPTransport.Options => {
  const isSecure = port === 465;
  const opts: SMTPTransport.Options & { family?: number } = {
    host: smtpHost,
    port,
    secure: isSecure,
    requireTLS: !isSecure,
    family: 4, // Force IPv4 (Render Linux containers often fail IPv6 outbound to Gmail SMTP)
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth:
      smtpUser && smtpPass
        ? {
            user: smtpUser,
            pass: smtpPass,
          }
        : undefined,
  };
  return opts;
};

export const transporter = nodemailer.createTransport(buildTransportOptions(primaryPort));
const fallbackTransporter = nodemailer.createTransport(buildTransportOptions(fallbackPort));

const isRetryableConnectionError = (error: any): boolean => {
  const code = String(error?.code || '').toUpperCase();
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === 'ETIMEDOUT' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ENETUNREACH' ||
    code === 'EHOSTUNREACH' ||
    code === 'ESOCKET' ||
    msg.includes('timeout') ||
    msg.includes('socket') ||
    msg.includes('connection')
  );
};

export const verifyMailConnection = async (): Promise<{
  provider: 'brevo-http' | 'resend-http' | 'smtp';
  hasBrevoApiKey: boolean;
  hasResendApiKey: boolean;
  hasSmtpUser: boolean;
  hasSmtpPassword: boolean;
  smtpHost: string;
  primaryPort: number;
  fallbackPort: number;
  ok: boolean;
  portUsed?: number;
  error?: string;
}> => {
  if (brevoApiKey) {
    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: { 'api-key': brevoApiKey, Accept: 'application/json' },
      });
      if (res.ok) {
        return {
          provider: 'brevo-http',
          hasBrevoApiKey: true,
          hasResendApiKey: Boolean(resendApiKey),
          hasSmtpUser: Boolean(smtpUser),
          hasSmtpPassword: Boolean(smtpPass),
          smtpHost,
          primaryPort: 443,
          fallbackPort: 443,
          ok: true,
          portUsed: 443,
        };
      }
      const errBody = await res.text();
      return {
        provider: 'brevo-http',
        hasBrevoApiKey: true,
        hasResendApiKey: Boolean(resendApiKey),
        hasSmtpUser: Boolean(smtpUser),
        hasSmtpPassword: Boolean(smtpPass),
        smtpHost,
        primaryPort: 443,
        fallbackPort: 443,
        ok: false,
        error: `Brevo API rejected key (HTTP ${res.status}): ${errBody.slice(0, 200)}`,
      };
    } catch (err: any) {
      return {
        provider: 'brevo-http',
        hasBrevoApiKey: true,
        hasResendApiKey: Boolean(resendApiKey),
        hasSmtpUser: Boolean(smtpUser),
        hasSmtpPassword: Boolean(smtpPass),
        smtpHost,
        primaryPort: 443,
        fallbackPort: 443,
        ok: false,
        error: `Brevo HTTP error: ${err?.message || err}`,
      };
    }
  }
  if (resendApiKey) {
    return {
      provider: 'resend-http',
      hasBrevoApiKey: false,
      hasResendApiKey: true,
      hasSmtpUser: Boolean(smtpUser),
      hasSmtpPassword: Boolean(smtpPass),
      smtpHost,
      primaryPort: 443,
      fallbackPort: 443,
      ok: true,
      portUsed: 443,
    };
  }
  if (!smtpUser || !smtpPass) {
    return {
      provider: 'smtp',
      hasBrevoApiKey: false,
      hasResendApiKey: false,
      hasSmtpUser: Boolean(smtpUser),
      hasSmtpPassword: Boolean(smtpPass),
      smtpHost,
      primaryPort,
      fallbackPort,
      ok: false,
      error: !smtpUser ? 'SMTP_USER is missing' : 'SMTP_PASSWORD is missing',
    };
  }

  try {
    await transporter.verify();
    return {
      provider: 'smtp',
      hasBrevoApiKey: false,
      hasResendApiKey: false,
      hasSmtpUser: true,
      hasSmtpPassword: true,
      smtpHost,
      primaryPort,
      fallbackPort,
      ok: true,
      portUsed: primaryPort,
    };
  } catch (primaryErr: any) {
    if (isRetryableConnectionError(primaryErr)) {
      try {
        await fallbackTransporter.verify();
        return {
          provider: 'smtp',
          hasBrevoApiKey: false,
          hasResendApiKey: false,
          hasSmtpUser: true,
          hasSmtpPassword: true,
          smtpHost,
          primaryPort,
          fallbackPort,
          ok: true,
          portUsed: fallbackPort,
        };
      } catch (fallbackErr: any) {
        return {
          provider: 'smtp',
          hasBrevoApiKey: false,
          hasResendApiKey: false,
          hasSmtpUser: true,
          hasSmtpPassword: true,
          smtpHost,
          primaryPort,
          fallbackPort,
          ok: false,
          error: `Primary(${primaryPort}): ${primaryErr?.message || primaryErr} | Fallback(${fallbackPort}): ${fallbackErr?.message || fallbackErr}`,
        };
      }
    }
    return {
      provider: 'smtp',
      hasBrevoApiKey: false,
      hasResendApiKey: false,
      hasSmtpUser: true,
      hasSmtpPassword: true,
      smtpHost,
      primaryPort,
      fallbackPort,
      ok: false,
      error: primaryErr?.message || String(primaryErr),
    };
  }
};

export const sendEmail = async (options: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<boolean> => {
  // 1. Prefer HTTPS Email APIs (Port 443 - never blocked on Render Free Tier)
  if (brevoApiKey) {
    const sent = await sendViaBrevoHttp(options);
    if (sent) return true;
  }

  if (resendApiKey) {
    const sent = await sendViaResendHttp(options);
    if (sent) return true;
  }

  // 2. Fallback to SMTP (local dev or Render Paid plan)
  if (!smtpUser || !smtpPass) {
    console.warn(
      `[Email Skipped - Configure BREVO_API_KEY / RESEND_API_KEY or SMTP credentials] To: ${options.to} | Subject: ${options.subject}`
    );
    return false;
  }

  const mailPayload = {
    from: `"NALMARA FASHION" <${(ENV.EMAIL_FROM || smtpUser).trim()}>`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  };

  try {
    const info = await transporter.sendMail(mailPayload);
    console.log(
      `[Email Sent:${primaryPort}] To: ${options.to} | Subject: ${options.subject} | MessageId: ${info.messageId}`
    );
    return true;
  } catch (primaryError: any) {
    console.error(
      `[Email Error:${primaryPort}] Failed to send to ${options.to} (${options.subject}):`,
      primaryError?.code || '',
      primaryError?.message || primaryError
    );

    if (isRetryableConnectionError(primaryError)) {
      try {
        const info = await fallbackTransporter.sendMail(mailPayload);
        console.log(
          `[Email Sent Fallback:${fallbackPort}] To: ${options.to} | Subject: ${options.subject} | MessageId: ${info.messageId}`
        );
        return true;
      } catch (fallbackError: any) {
        console.error(
          `[Email Error Fallback:${fallbackPort}] Failed to send to ${options.to} (${options.subject}):`,
          fallbackError?.code || '',
          fallbackError?.message || fallbackError
        );
      }
    }
    return false;
  }
};
