import { Router, Request, Response } from 'express';
import {
  sendAdminNewsletterNotification,
  sendContactEnquiryEmails,
} from '../services/mail.service.js';
import { publicFormLimiter } from '../middleware/rateLimiter.js';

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

    await sendContactEnquiryEmails({
      name: rawName,
      email: rawEmail,
      phone: rawPhone,
      enquiryType: rawEnquiryType,
      message: rawMessage,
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
