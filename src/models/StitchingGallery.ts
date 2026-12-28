import mongoose, { Schema, Document } from 'mongoose';

export interface IStitchingGallery extends Document {
  serviceSlug: string;
  serviceName: string;
  modelName: string;
  imageUrl: string;
  galleryImages?: string[];
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const StitchingGallerySchema = new Schema<IStitchingGallery>(
  {
    serviceSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    serviceName: {
      type: String,
      required: true,
      trim: true,
    },
    modelName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
    },
    galleryImages: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

StitchingGallerySchema.index({ serviceSlug: 1, displayOrder: 1, createdAt: -1 });

export const StitchingGallery = mongoose.model<IStitchingGallery>(
  'StitchingGallery',
  StitchingGallerySchema
);
