import mongoose, { Schema, Document } from 'mongoose';

export type ContactEnquiryStatus =
  | 'New'
  | 'In Progress'
  | 'Contacted'
  | 'Converted'
  | 'Closed';

export interface IContactEnquiry extends Document {
  enquiryNumber: string;
  name: string;
  email: string;
  phone: string;
  enquiryType: string;
  message: string;
  status: ContactEnquiryStatus;
  adminNotes: string;
  followUpDate?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ContactEnquirySchema = new Schema<IContactEnquiry>(
  {
    enquiryNumber: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, default: '', trim: true, index: true },
    enquiryType: { type: String, default: 'General Enquiry', trim: true, index: true },
    message: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['New', 'In Progress', 'Contacted', 'Converted', 'Closed'],
      default: 'New',
      index: true,
    },
    adminNotes: { type: String, default: '', trim: true },
    followUpDate: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ContactEnquiry = mongoose.model<IContactEnquiry>(
  'ContactEnquiry',
  ContactEnquirySchema
);
