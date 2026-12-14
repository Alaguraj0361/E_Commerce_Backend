import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { StitchingGallery } from '../models/StitchingGallery.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

export const getStitchingGallery = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawSlug = typeof req.query.serviceSlug === 'string' ? req.query.serviceSlug.trim().toLowerCase() : '';
    const includeAll = req.query.all === 'true';

    const query: Record<string, unknown> = {};
    if (rawSlug && rawSlug !== 'all') {
      query.serviceSlug = rawSlug;
    }
    if (!includeAll) {
      query.isActive = true;
    }

    const items = await StitchingGallery.find(query).sort({ displayOrder: 1, createdAt: -1 });
    sendSuccess(res, 'Stitching gallery fetched successfully', items);
  } catch (error) {
    next(error);
  }
};

export const createStitchingGalleryItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { serviceSlug, serviceName, modelName, imageUrl, isActive, displayOrder } = req.body;

    const cleanSlug = typeof serviceSlug === 'string' ? serviceSlug.trim().toLowerCase() : '';
    const cleanServiceName = typeof serviceName === 'string' ? serviceName.trim() : '';
    const cleanModelName = typeof modelName === 'string' ? modelName.trim() : '';
    const cleanImageUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';

    if (!cleanSlug || !cleanServiceName || !cleanModelName || !cleanImageUrl) {
      sendError(res, 'Service, model name, and gallery image are required', 400);
      return;
    }

    const created = await StitchingGallery.create({
      serviceSlug: cleanSlug,
      serviceName: cleanServiceName,
      modelName: cleanModelName,
      imageUrl: cleanImageUrl,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      displayOrder: Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 0,
    });

    sendSuccess(res, 'Gallery item created successfully', created, 201);
  } catch (error) {
    next(error);
  }
};

export const updateStitchingGalleryItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid gallery item ID', 400);
      return;
    }

    const { serviceSlug, serviceName, modelName, imageUrl, isActive, displayOrder } = req.body;
    const updates: Record<string, unknown> = {};

    if (typeof serviceSlug === 'string' && serviceSlug.trim()) {
      updates.serviceSlug = serviceSlug.trim().toLowerCase();
    }
    if (typeof serviceName === 'string' && serviceName.trim()) {
      updates.serviceName = serviceName.trim();
    }
    if (typeof modelName === 'string' && modelName.trim()) {
      updates.modelName = modelName.trim();
    }
    if (typeof imageUrl === 'string' && imageUrl.trim()) {
      updates.imageUrl = imageUrl.trim();
    }
    if (isActive !== undefined) {
      updates.isActive = Boolean(isActive);
    }
    if (displayOrder !== undefined && Number.isFinite(Number(displayOrder))) {
      updates.displayOrder = Number(displayOrder);
    }

    const updated = await StitchingGallery.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      sendError(res, 'Gallery item not found', 404);
      return;
    }

    sendSuccess(res, 'Gallery item updated successfully', updated);
  } catch (error) {
    next(error);
  }
};

export const deleteStitchingGalleryItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid gallery item ID', 400);
      return;
    }

    const deleted = await StitchingGallery.findByIdAndDelete(id);
    if (!deleted) {
      sendError(res, 'Gallery item not found', 404);
      return;
    }

    sendSuccess(res, 'Gallery item deleted successfully', { id });
  } catch (error) {
    next(error);
  }
};
