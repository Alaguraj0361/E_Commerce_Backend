import jwt, { SignOptions } from 'jsonwebtoken';
import { Response } from 'express';
import { ENV } from '../config/env.js';
import { UserRole } from '../models/User.js';

export interface TokenPayload {
  userId: string;
  role: UserRole;
  email: string;
}

export const generateAccessToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: ENV.JWT_EXPIRES_IN as any,
  };
  return jwt.sign(payload, ENV.JWT_SECRET, options);
};

export const generateRefreshToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: ENV.JWT_REFRESH_EXPIRES_IN as any,
  };
  return jwt.sign(payload, ENV.JWT_REFRESH_SECRET, options);
};

export const verifyAccessToken = (token: string): TokenPayload => {
  return jwt.verify(token, ENV.JWT_SECRET) as TokenPayload;
};

export const verifyRefreshToken = (token: string): TokenPayload => {
  return jwt.verify(token, ENV.JWT_REFRESH_SECRET) as TokenPayload;
};

function getCookieOptions(maxAge?: number) {
  const isProduction = ENV.NODE_ENV === 'production';
  const isCustomDomain =
    isProduction &&
    (ENV.FRONTEND_URL.includes('nalmarafashion.com') || ENV.ADMIN_URL.includes('nalmarafashion.com'));

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: (isCustomDomain ? 'lax' : isProduction ? 'none' : 'lax') as 'lax' | 'none',
    ...(isCustomDomain ? { domain: '.nalmarafashion.com' } : {}),
    ...(typeof maxAge === 'number' ? { maxAge } : {}),
    path: '/',
  };
}

export const setAuthCookies = (res: Response, accessToken: string, refreshToken?: string): void => {
  res.cookie('token', accessToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));

  if (refreshToken) {
    res.cookie('refreshToken', refreshToken, getCookieOptions(30 * 24 * 60 * 60 * 1000));
  }
};

export const clearAuthCookies = (res: Response): void => {
  const opts = getCookieOptions();
  res.clearCookie('token', opts);
  res.clearCookie('refreshToken', opts);
  // Also clear any legacy host-only cookies without domain attribute
  if (opts.domain) {
    const hostOnly = { ...opts };
    delete (hostOnly as any).domain;
    res.clearCookie('token', hostOnly);
    res.clearCookie('refreshToken', hostOnly);
  }
};
