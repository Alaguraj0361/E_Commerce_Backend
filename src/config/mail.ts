import nodemailer from 'nodemailer';
import { ENV } from './env.js';

const smtpUser = (ENV.SMTP_USER || '').trim();
const smtpPass = (ENV.SMTP_PASSWORD || '').trim();

export const transporter = nodemailer.createTransport({
  host: (ENV.SMTP_HOST || 'smtp.gmail.com').trim(),
  port: ENV.SMTP_PORT,
  secure: ENV.SMTP_PORT === 465,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: smtpUser
    ? {
        user: smtpUser,
        pass: smtpPass,
      }
    : undefined,
});

export const sendEmail = async (options: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<boolean> => {
  try {
    if (!smtpUser) {
      console.warn(`[Email Mock - SMTP_USER missing] To: ${options.to} | Subject: ${options.subject}`);
      return false;
    }
    const info = await transporter.sendMail({
      from: `"NALMARA FASHION" <${(ENV.EMAIL_FROM || smtpUser).trim()}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    console.log(`[Email Sent] To: ${options.to} | Subject: ${options.subject} | MessageId: ${info.messageId}`);
    return true;
  } catch (error: any) {
    console.error(`[Email Error] Failed to send to ${options.to} (${options.subject}):`, error?.message || error);
    return false;
  }
};
