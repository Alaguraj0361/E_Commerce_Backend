import { Router, Request, Response } from 'express';
import { sendEmail } from '../config/mail.js';
import { ENV } from '../config/env.js';
import { sendAdminNewsletterNotification } from '../services/mail.service.js';
import { publicFormLimiter } from '../middleware/rateLimiter.js';
import { escapeHtml, sanitizeHeader } from '../middleware/sanitize.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/enquiry', publicFormLimiter, async (req: Request, res: Response) => {
  try {
    const rawName = String(req.body?.name || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone || '').trim();
    const rawEnquiryType = String(req.body?.enquiryType || 'General').trim();
    const rawMessage = String(req.body?.message || '').trim();

    if (!rawName || !rawEmail || !rawMessage) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and message are required fields.',
      });
    }

    if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 160) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    const safeNameHtml = escapeHtml(rawName.slice(0, 120));
    const safeEmailHtml = escapeHtml(rawEmail);
    const safePhoneHtml = escapeHtml(rawPhone.slice(0, 30) || 'Not provided');
    const safeTypeHtml = escapeHtml(rawEnquiryType.slice(0, 80) || 'General');
    const safeMessageHtml = escapeHtml(rawMessage.slice(0, 2000)).replace(/\n/g, '<br/>');
    const safeSubject = sanitizeHeader(`[NALMARA FASHION Enquiry] ${rawEnquiryType} from ${rawName}`);

    // 1. Send notification to admin (nalmarafashion@gmail.com)
    await sendEmail({
      to: ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com',
      subject: safeSubject,
      html: `
        <div style="font-family: serif; color: #1a1a1a; max-width: 600px; border: 1px solid #D4AF37; padding: 24px; border-radius: 12px; background: #FAF8F5;">
          <h2 style="color: #760159; border-bottom: 2px solid #D4AF37; padding-bottom: 8px;">New Customer Enquiry Received</h2>
          <p><strong>Customer Name:</strong> ${safeNameHtml}</p>
          <p><strong>Email:</strong> <a href="mailto:${safeEmailHtml}" style="color: #760159;">${safeEmailHtml}</a></p>
          <p><strong>Phone:</strong> ${safePhoneHtml}</p>
          <p><strong>Enquiry Type:</strong> ${safeTypeHtml}</p>
          <p><strong>Message:</strong></p>
          <div style="background: #ffffff; padding: 16px; border-left: 4px solid #D4AF37; border-radius: 4px; font-style: italic;">
            ${safeMessageHtml}
          </div>
          <p style="margin-top: 20px; font-size: 11px; color: #777;">Received via NALMARA FASHION Storefront Contact Form</p>
        </div>
      `,
    });

    // 2. Send customer acknowledgment email
    await sendEmail({
      to: rawEmail,
      subject: `Thank you for contacting NALMARA FASHION • We Received Your Enquiry`,
      html: `
        <div style="font-family: serif; color: #1a1a1a; max-width: 600px; border: 1px solid #D4AF37; padding: 24px; border-radius: 12px; background: #FAF8F5;">
          <h2 style="color: #760159; margin-bottom: 4px;">NALMARA FASHION COUTURE</h2>
          <p style="font-size: 11px; letter-spacing: 2px; color: #B8860B; text-transform: uppercase;">Tradition Meets Modern Royalty</p>
          <hr style="border: none; border-top: 1px solid #D4AF37; margin: 16px 0;" />
          <p>Dear ${safeNameHtml},</p>
          <p>Thank you for reaching out to NALMARA FASHION. Our bespoke styling concierge has received your enquiry regarding <strong>${safeTypeHtml}</strong>.</p>
          <p>A senior designer or dedicated stylist will review your request and get in touch with you within <strong>24 business hours</strong>.</p>
          <p>If your enquiry is urgent or you wish to schedule a private video consultation, please contact our concierge team at <strong style="color: #760159;">7871207631 (Boutique &amp; Orders)  |  6383163609 (Custom Stitching)</strong>.</p>
          <br/>
          <p style="font-style: italic; color: #555;">With royal regards,<br/><strong>The NALMARA FASHION Concierge Team</strong></p>
        </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: 'Thank you! Your enquiry has been received. Our concierge team will reach out to you shortly.',
    });
  } catch (error) {
    console.error('[Contact Enquiry Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'An error occurred while submitting your enquiry. Please try again or contact us directly.',
    });
  }
});

// VIP Newsletter Subscription Endpoint
router.post('/newsletter', publicFormLimiter, async (req: Request, res: Response) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 160) {
      return res.status(400).json({
        success: false,
        message: 'A valid email address is required to subscribe.',
      });
    }

    // Alert Admin & send VIP welcome email to subscriber
    await sendAdminNewsletterNotification(cleanEmail);

    return res.status(200).json({
      success: true,
      message: 'Welcome to the Nalmara Couture Circle! Check your inbox for exclusive patron previews.',
    });
  } catch (error) {
    console.error('[Newsletter Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process subscription. Please try again.',
    });
  }
});

export default router;
