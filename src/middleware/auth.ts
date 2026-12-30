import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/jwt.js';
import { User, IUser, UserRole } from '../models/User.js';
import { sendError } from '../utils/apiResponse.js';

export interface AuthenticatedRequest extends Request {
  user?: IUser;
  tokenPayload?: TokenPayload;
}

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Collect candidate tokens: prioritize explicit Authorization Bearer header
    // over shared subdomain cookie so a stale/cross-subdomain cookie never overrides a fresh login.
    const candidateTokens: string[] = [];
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const bearer = req.headers.authorization.split(' ')[1]?.trim();
      if (bearer && bearer !== 'null' && bearer !== 'undefined') {
        candidateTokens.push(bearer);
      }
    }
    if (req.cookies && req.cookies.token) {
      const cookieTok = String(req.cookies.token).trim();
      if (cookieTok && !candidateTokens.includes(cookieTok)) {
        candidateTokens.push(cookieTok);
      }
    }

    if (candidateTokens.length === 0) {
      sendError(res, 'Authentication required. Please log in.', 401);
      return;
    }

    let payload: TokenPayload | null = null;
    for (const candidate of candidateTokens) {
      try {
        payload = verifyAccessToken(candidate);
        break;
      } catch {
        // Try next candidate token
      }
    }

    if (!payload) {
      sendError(res, 'Invalid or expired token. Please log in again.', 401);
      return;
    }

    const user = await User.findById(payload.userId);

    if (!user) {
      sendError(res, 'User session expired or user no longer exists.', 401);
      return;
    }

    if (user.isActive === false) {
      sendError(res, 'This account has been deactivated. Please contact an administrator.', 403);
      return;
    }

    // Invalidate tokens issued before the most recent password change/reset
    if (user.passwordChangedAt && typeof (payload as any).iat === 'number') {
      const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if ((payload as any).iat < changedAtSec) {
        sendError(res, 'Session invalidated after password change. Please log in again.', 401);
        return;
      }
    }

    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (error) {
    sendError(res, 'Invalid or expired token. Please log in again.', 401);
  }
};

export const optionalAuth = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const candidateTokens: string[] = [];
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const bearer = req.headers.authorization.split(' ')[1]?.trim();
      if (bearer && bearer !== 'null' && bearer !== 'undefined') {
        candidateTokens.push(bearer);
      }
    }
    if (req.cookies && req.cookies.token) {
      const cookieTok = String(req.cookies.token).trim();
      if (cookieTok && !candidateTokens.includes(cookieTok)) {
        candidateTokens.push(cookieTok);
      }
    }

    for (const candidate of candidateTokens) {
      try {
        const payload = verifyAccessToken(candidate);
        const user = await User.findById(payload.userId);
        if (user && user.isActive !== false) {
          req.user = user;
          req.tokenPayload = payload;
          break;
        }
      } catch {
        // Try next candidate
      }
    }
  } catch (error) {
    // Continue as guest
  }
  next();
};

export const requireRoles = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 'Authentication required. Please log in.', 401);
      return;
    }
    if (req.user.role === 'customer') {
      sendError(res, 'Access denied. Customer accounts are not allowed in the Admin Panel.', 403);
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      sendError(res, 'Access denied. Your role does not have permission for this action.', 403);
      return;
    }
    next();
  };
};

export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user || req.user.role !== 'admin') {
    sendError(res, 'Access denied. Administrator privileges required.', 403);
    return;
  }
  next();
};
