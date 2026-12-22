import { z } from 'zod';
import { ValidationError } from '../db/errors';

/**
 * Validate safe HTTP/HTTPS or root-relative URLs.
 * Explicitly blocks javascript:, data:, vbscript:, and protocol-relative // bypasses.
 */
export function isSafeHttpOrRelativeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const attributionSchema = z
  .object({
    utm_source: z.string().trim().max(120).default(''),
    utm_medium: z.string().trim().max(120).default(''),
    utm_campaign: z.string().trim().max(180).default(''),
    utm_content: z.string().trim().max(180).default(''),
    utm_term: z.string().trim().max(180).default(''),
    landing_page: z
      .string()
      .trim()
      .max(500)
      .default('')
      .refine((v) => v === '' || isSafeHttpOrRelativeUrl(v), {
        message: 'Landing page must be a valid HTTP(S) or relative URL.',
      }),
    referrer: z
      .string()
      .trim()
      .max(500)
      .default('')
      .refine((v) => v === '' || isSafeHttpOrRelativeUrl(v), {
        message: 'Referrer must be a valid HTTP(S) or relative URL.',
      }),
  })
  .strict();

export const contactSubmissionSchema = z
  .object({
    form_slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/)
      .min(2)
      .max(60)
      .default('contact'),
    full_name: z.string().trim().min(2, 'Please enter your name.').max(120),
    email: z.email('Please enter a valid email address.').trim().max(254),
    phone: z
      .string()
      .trim()
      .max(30)
      .default('')
      .refine((v) => v === '' || /^[0-9+\-\s()]{7,30}$/.test(v), {
        message: 'Please enter a valid phone number.',
      }),
    topic: z.string().trim().min(2).max(80).default('consulting'),
    message: z.string().trim().min(10, 'Please include a short message (at least 10 characters).').max(4000),
    consent_granted: z.boolean().default(false),
    turnstile_token: z.string().trim().max(2048).optional(),
    attribution: attributionSchema.optional(),
  })
  .strict();

export const newsletterSchema = z
  .object({
    email: z.email('Please enter a valid email address.').trim().max(254),
    source_page: z
      .string()
      .trim()
      .max(300)
      .default('/')
      .refine((v) => isSafeHttpOrRelativeUrl(v), 'Invalid source page.'),
    consent_granted: z.literal(true, {
      message: 'Consent is required to subscribe.',
    }),
    turnstile_token: z.string().trim().max(2048).optional(),
    attribution: attributionSchema.optional(),
  })
  .strict();

export type ContactSubmissionInput = z.infer<typeof contactSubmissionSchema>;
export type NewsletterInput = z.infer<typeof newsletterSchema>;
export type AttributionInput = z.infer<typeof attributionSchema>;

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || 'body';
      details[key] ??= [];
      details[key].push(issue.message);
    }
    throw new ValidationError('Invalid request payload.', details);
  }
  return result.data;
}

/**
 * Strip ASCII control chars except newline/tab for safe storage & display.
 */
export function sanitizePlainText(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}
