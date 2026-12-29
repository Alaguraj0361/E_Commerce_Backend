import nodemailer from 'nodemailer';
import { ENV } from './env.js';

const smtpHost = (ENV.SMTP_HOST || 'smtp.gmail.com').trim();
const primaryPort = ENV.SMTP_PORT || 465;
const fallbackPort = primaryPort === 465 ? 587 : 465;
const smtpUser = (ENV.SMTP_USER || '').trim();
const smtpPass = (ENV.SMTP_PASSWORD || '').replace(/\s+/g, '');
const emailServiceUrl = (ENV.EMAIL_SERVICE_URL || '').trim();
const emailApiSecret = (ENV.EMAIL_API_SECRET || '').trim();

const buildTransportOptions = (port: number): any => {
  const isSecure = port === 465;
  return {
    host: smtpHost,
    port,
    secure: isSecure,
    requireTLS: !isSecure,
    family: 4,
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
};

export const transporter: any = nodemailer.createTransport(buildTransportOptions(primaryPort));
const fallbackTransporter: any = nodemailer.createTransport(buildTransportOptions(fallbackPort));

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

// Primary Production Transport: Vercel /api/send-email SMTP Relay over HTTPS (Port 443)
// Same proven architecture as Karthick Earth Movers (bypasses Render Free Tier SMTP block)
const sendViaVercelRelay = async (options: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<boolean> => {
  if (!emailServiceUrl || !emailApiSecret) return false;

  try {
    const response = await fetch(emailServiceUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-secret': emailApiSecret,
      },
      body: JSON.stringify({
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      }),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.success) {
      console.error(
        `[Email Error:VercelRelay ${response.status}] To: ${options.to} (${options.subject}):`,
        data?.message || response.statusText
      );
      return false;
    }

    console.log(
      `[Email Sent:VercelRelay] To: ${options.to} | Subject: ${options.subject} | MessageId: ${data?.messageId || 'ok'}`
    );
    return true;
  } catch (error: any) {
    console.error(
      `[Email Error:VercelRelay] Failed to reach ${emailServiceUrl} for ${options.to}:`,
      error?.message || error
    );
    return false;
  }
};

export const verifyMailConnection = async (): Promise<{
  provider: 'vercel-smtp-relay' | 'smtp';
  hasEmailServiceUrl: boolean;
  hasEmailApiSecret: boolean;
  hasSmtpUser: boolean;
  hasSmtpPassword: boolean;
  smtpHost: string;
  primaryPort: number;
  fallbackPort: number;
  ok: boolean;
  portUsed?: number;
  error?: string;
}> => {
  if (emailServiceUrl && emailApiSecret) {
    return {
      provider: 'vercel-smtp-relay',
      hasEmailServiceUrl: true,
      hasEmailApiSecret: true,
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
      hasEmailServiceUrl: Boolean(emailServiceUrl),
      hasEmailApiSecret: Boolean(emailApiSecret),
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
      hasEmailServiceUrl: Boolean(emailServiceUrl),
      hasEmailApiSecret: Boolean(emailApiSecret),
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
          hasEmailServiceUrl: Boolean(emailServiceUrl),
          hasEmailApiSecret: Boolean(emailApiSecret),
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
          hasEmailServiceUrl: Boolean(emailServiceUrl),
          hasEmailApiSecret: Boolean(emailApiSecret),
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
      hasEmailServiceUrl: Boolean(emailServiceUrl),
      hasEmailApiSecret: Boolean(emailApiSecret),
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
  // 1. Prefer Vercel /api/send-email SMTP Relay when configured (works on Render Free Tier)
  if (emailServiceUrl && emailApiSecret) {
    const sent = await sendViaVercelRelay(options);
    if (sent) return true;
  }

  // 2. Direct SMTP fallback (for local development or paid hosting)
  if (!smtpUser || !smtpPass) {
    console.warn(
      `[Email Skipped - Set EMAIL_SERVICE_URL + EMAIL_API_SECRET or SMTP credentials] To: ${options.to} | Subject: ${options.subject}`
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
