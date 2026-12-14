import { Request, Response, NextFunction } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 12 || value === null || value === undefined) return value;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeValue(value[i], depth + 1);
    }
    return value;
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        delete obj[key];
      } else {
        obj[key] = sanitizeValue(obj[key], depth + 1);
      }
    }
    return obj;
  }

  return value;
}

/**
 * Strips MongoDB operator injection (`$...`, dotted keys) and prototype pollution keys
 * from incoming body, query, and route parameters.
 */
export const sanitizeInputs = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.body && typeof req.body === 'object') sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') sanitizeValue(req.params);
  next();
};

/**
 * Escapes RegExp metacharacters and enforces a bounded length to prevent ReDoS attacks.
 */
export function escapeRegex(input: string, maxLen = 100): string {
  return input.trim().slice(0, maxLen).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Escapes HTML special characters before embedding user input into HTML email templates.
 */
export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Removes CR/LF characters to prevent SMTP header injection.
 */
export function sanitizeHeader(input: unknown, maxLen = 160): string {
  return String(input ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
