import { Router, Request, Response } from 'express';
import {
  sendAdminNewsletterNotification,
  sendContactEnquiryEmails,
} from '../services/mail.service.js';
import { publicFormLimiter } from '../middleware/rateLimiter.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { escapeRegex } from '../middleware/sanitize.js';
import { ContactEnquiry, ContactEnquiryStatus } from '../models/ContactEnquiry.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_STATUSES: ContactEnquiryStatus[] = [
  'New',
  'In Progress',
  'Contacted',
  'Converted',
  'Closed',
];

async function generateNextEnquiryNumber(): Promise<string> {
  const existing = await ContactEnquiry.find({ enquiryNumber: /^ENQ-\d+$/i })
    .select('enquiryNumber')
    .lean();

  let maxSeq = 0;
  for (const doc of existing) {
    const match = String(doc.enquiryNumber || '').match(/^ENQ-(\d+)$/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `ENQ-${String(maxSeq + 1 + attempt).padStart(4, '0')}`;
    const taken = await ContactEnquiry.exists({ enquiryNumber: candidate });
    if (!taken) return candidate;
  }
  return `ENQ-${Date.now().toString().slice(-6)}`;
}

// Public Contact Page Enquiry Submission
router.post('/enquiry', publicFormLimiter, async (req: Request, res: Response) => {
  try {
    const rawName = String(req.body?.name || '').trim();
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone || '').trim();
    const rawEnquiryType = String(req.body?.enquiryType || 'General Enquiry').trim();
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

    // Save enquiry record to MongoDB for Admin tracking
    const enquiryNumber = await generateNextEnquiryNumber();
    const savedEnquiry = await ContactEnquiry.create({
      enquiryNumber,
      name: rawName,
      email: rawEmail,
      phone: rawPhone,
      enquiryType: rawEnquiryType,
      message: rawMessage,
      status: 'New',
    });

    // Send admin + customer confirmation emails (non-blocking if mail hiccups)
    try {
      await sendContactEnquiryEmails({
        name: rawName,
        email: rawEmail,
        phone: rawPhone,
        enquiryType: rawEnquiryType,
        message: rawMessage,
      });
    } catch (mailErr) {
      console.error('[Contact Enquiry Mail Warning]:', mailErr);
    }

    return res.status(200).json({
      success: true,
      message:
        'Thank you! Your enquiry has been received. Our concierge team will reach out to you shortly.',
      data: {
        enquiryNumber: savedEnquiry.enquiryNumber,
        id: savedEnquiry._id,
      },
    });
  } catch (error) {
    console.error('[Contact Enquiry Error]:', error);
    return res.status(500).json({
      success: false,
      message:
        'An error occurred while submitting your enquiry. Please try again or contact us directly.',
    });
  }
});

// Admin: List all Contact Enquiries with status counts
router.get(
  '/enquiries',
  authenticate,
  requireRoles('admin', 'manager'),
  async (req: Request, res: Response) => {
    try {
      const { status, search } = req.query;
      const query: Record<string, any> = {};

      if (status && status !== 'all' && VALID_STATUSES.includes(status as ContactEnquiryStatus)) {
        query.status = status;
      }

      if (search && typeof search === 'string' && search.trim()) {
        const q = escapeRegex(search.trim());
        query.$or = [
          { enquiryNumber: { $regex: q, $options: 'i' } },
          { name: { $regex: q, $options: 'i' } },
          { email: { $regex: q, $options: 'i' } },
          { phone: { $regex: q, $options: 'i' } },
          { enquiryType: { $regex: q, $options: 'i' } },
          { message: { $regex: q, $options: 'i' } },
        ];
      }

      const [enquiries, allStatuses] = await Promise.all([
        ContactEnquiry.find(query).sort({ createdAt: -1 }),
        ContactEnquiry.find({}).select('status').lean(),
      ]);

      const counts: Record<string, number> = {
        total: allStatuses.length,
        New: 0,
        'In Progress': 0,
        Contacted: 0,
        Converted: 0,
        Closed: 0,
      };
      for (const item of allStatuses) {
        if (item.status && counts[item.status] !== undefined) {
          counts[item.status] += 1;
        }
      }

      sendSuccess(res, 'Contact enquiries retrieved successfully', {
        enquiries,
        counts,
      });
    } catch (error) {
      console.error('[Get Contact Enquiries Error]:', error);
      sendError(res, 'Failed to load contact enquiries', 500);
    }
  }
);

// Admin: Update Enquiry Status, Admin Notes & Follow-Up Date
router.patch(
  '/enquiries/:id',
  authenticate,
  requireRoles('admin', 'manager'),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updates: Record<string, any> = {};

      if (req.body?.status !== undefined) {
        if (!VALID_STATUSES.includes(req.body.status)) {
          sendError(res, 'Invalid enquiry status', 400);
          return;
        }
        updates.status = req.body.status;
      }

      if (req.body?.adminNotes !== undefined) {
        updates.adminNotes = String(req.body.adminNotes).trim();
      }

      if (req.body?.followUpDate !== undefined) {
        updates.followUpDate = String(req.body.followUpDate).trim();
      }

      const updated = await ContactEnquiry.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      );

      if (!updated) {
        sendError(res, 'Contact enquiry not found', 404);
        return;
      }

      sendSuccess(res, 'Enquiry updated successfully', updated);
    } catch (error) {
      console.error('[Update Contact Enquiry Error]:', error);
      sendError(res, 'Failed to update contact enquiry', 500);
    }
  }
);

// Admin: Delete Enquiry
router.delete(
  '/enquiries/:id',
  authenticate,
  requireRoles('admin', 'manager'),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const deleted = await ContactEnquiry.findByIdAndDelete(id);
      if (!deleted) {
        sendError(res, 'Contact enquiry not found', 404);
        return;
      }
      sendSuccess(res, 'Contact enquiry deleted successfully', { id: deleted._id });
    } catch (error) {
      console.error('[Delete Contact Enquiry Error]:', error);
      sendError(res, 'Failed to delete contact enquiry', 500);
    }
  }
);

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
      message:
        'Welcome to the Nalmara Couture Circle! Check your inbox for exclusive patron previews.',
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
