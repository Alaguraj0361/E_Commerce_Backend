import nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport/index.js';
import { ENV } from './env.js';

const smtpHost = (ENV.SMTP_HOST || 'smtp.gmail.com').trim();
const primaryPort = ENV.SMTP_PORT || 465;
const fallbackPort = primaryPort === 465 ? 587 : 465;
const smtpUser = (ENV.SMTP_USER || '').trim();
const smtpPass = (ENV.SMTP_PASSWORD || '').replace(/\s+/g, '');

const buildTransportOptions = (port: number): SMTPTransport.Options => {
  const isSecure = port === 465;
  const opts: SMTPTransport.Options & { family?: number } = {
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
  provider: 'smtp';
  hasSmtpUser: boolean;
  hasSmtpPassword: boolean;
  smtpHost: string;
  primaryPort: number;
  fallbackPort: number;
  ok: boolean;
  portUsed?: number;
  error?: string;
}> => {
  if (!smtpUser || !smtpPass) {
    return {
      provider: 'smtp',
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
  if (!smtpUser || !smtpPass) {
    console.warn(
      `[Email Skipped - ${!smtpUser ? 'SMTP_USER' : 'SMTP_PASSWORD'} missing] To: ${options.to} | Subject: ${options.subject}`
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
