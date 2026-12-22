import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';
import { sanitizePlainText } from '../../../../security/validation';

export const prerender = false;

const VALID_FIELD_TYPES = [
  'text',
  'email',
  'phone',
  'number',
  'textarea',
  'dropdown',
  'radio',
  'checkbox',
  'date',
  'url',
  'hidden_attribution',
  'file',
] as const;

const FieldSchema = z.object({
  name: z.string().trim().regex(/^[a-z][a-z0-9_]*$/, 'Use lowercase snake_case field names.').max(64),
  label: z.string().trim().min(1).max(120),
  field_type: z.enum(VALID_FIELD_TYPES),
  required: z.boolean().optional().default(false),
  placeholder: z.string().max(160).optional().default(''),
  help_text: z.string().max(240).optional().default(''),
  options: z.array(z.string().max(120)).max(40).optional().default([]),
  sort_order: z.number().int().min(0).max(9999).optional().default(0),
});

const CreateOrDuplicateSchema = z.object({
  action: z.enum(['create', 'duplicate']),
  sourceFormId: z.string().max(100).optional(),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, 'Use lowercase slug characters.').max(80),
  name: z.string().trim().min(2).max(120),
  description: z.string().max(400).optional().default(''),
  thank_you_path: z.string().startsWith('/thank-you/').max(120).optional().default('/thank-you/contact/'),
  notification_recipients: z.array(z.email()).max(10).optional().default([]),
  send_confirmation_email: z.boolean().optional().default(false),
  allow_file_uploads: z.boolean().optional().default(false),
  status: z.enum(['draft', 'active', 'inactive']).optional().default('draft'),
  fields: z.array(FieldSchema).max(40).optional(),
});

const UpdateFormSchema = z.object({
  id: z.string().trim().min(3).max(100),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().max(400).optional(),
  status: z.enum(['draft', 'active', 'inactive']).optional(),
  thank_you_path: z.string().startsWith('/thank-you/').max(120).optional(),
  notification_recipients: z.array(z.email()).max(10).optional(),
  send_confirmation_email: z.boolean().optional(),
  allow_file_uploads: z.boolean().optional(),
  fields: z.array(FieldSchema).max(40).optional(),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'forms:read');

    const [formsRes, fieldsRes] = await Promise.all([
      db.prepare(`SELECT * FROM form_definitions ORDER BY name ASC`).all<{ id: string }>(),
      db.prepare(`SELECT * FROM form_fields ORDER BY sort_order ASC`).all<{ form_id: string }>(),
    ]);

    const fieldMap = new Map<string, unknown[]>();
    for (const field of fieldsRes.results) {
      const list = fieldMap.get(field.form_id) ?? [];
      list.push(field);
      fieldMap.set(field.form_id, list);
    }

    const forms = formsRes.results.map((form) => ({
      ...form,
      fields: fieldMap.get(form.id) ?? [],
    }));

    return jsonResponse({ forms });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    verifySameOriginCsrf(request);
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'forms:write');

    const body = await request.json().catch(() => null);
    const parsed = CreateOrDuplicateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid form definition.');
    }

    const existing = await db
      .prepare(`SELECT id FROM form_definitions WHERE slug = ? LIMIT 1`)
      .bind(parsed.data.slug)
      .first();
    if (existing) {
      throw new AppError('SLUG_EXISTS', 'A form with this slug already exists.', 409, true);
    }

    const newId = generateId('form');
    const ts = nowIso();

    await db
      .prepare(
        `INSERT INTO form_definitions (
           id, slug, name, description, status, thank_you_path,
           notification_recipients_json, send_confirmation_email,
           allow_file_uploads, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        newId,
        parsed.data.slug,
        sanitizePlainText(parsed.data.name),
        sanitizePlainText(parsed.data.description),
        parsed.data.status,
        parsed.data.thank_you_path,
        JSON.stringify(parsed.data.notification_recipients),
        parsed.data.send_confirmation_email ? 1 : 0,
        parsed.data.allow_file_uploads ? 1 : 0,
        ts,
        ts,
      )
      .run();

    if (parsed.data.action === 'duplicate' && parsed.data.sourceFormId) {
      const sourceFields = await db
        .prepare(`SELECT * FROM form_fields WHERE form_id = ? ORDER BY sort_order ASC`)
        .bind(parsed.data.sourceFormId)
        .all<{
          name: string;
          label: string;
          field_type: string;
          required: number;
          placeholder: string;
          help_text: string;
          options_json: string;
          validation_json: string;
          sort_order: number;
        }>();
      for (const f of sourceFields.results) {
        await db
          .prepare(
            `INSERT INTO form_fields (
               id, form_id, name, label, field_type, required, placeholder,
               help_text, options_json, validation_json, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            generateId('fld'),
            newId,
            f.name,
            f.label,
            f.field_type,
            f.required,
            f.placeholder,
            f.help_text,
            f.options_json,
            f.validation_json,
            f.sort_order,
          )
          .run();
      }
    } else if (parsed.data.fields) {
      for (const [idx, f] of parsed.data.fields.entries()) {
        await db
          .prepare(
            `INSERT INTO form_fields (
               id, form_id, name, label, field_type, required, placeholder,
               help_text, options_json, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            generateId('fld'),
            newId,
            f.name,
            sanitizePlainText(f.label),
            f.field_type,
            f.required ? 1 : 0,
            sanitizePlainText(f.placeholder),
            sanitizePlainText(f.help_text),
            JSON.stringify(f.options),
            f.sort_order || (idx + 1) * 10,
          )
          .run();
      }
    }

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: parsed.data.action === 'duplicate' ? 'form.duplicated' : 'form.created',
      resourceType: 'form_definition',
      resourceId: newId,
      metadata: { slug: parsed.data.slug, status: parsed.data.status },
      ipHash,
    });

    return jsonResponse({ ok: true, id: newId, slug: parsed.data.slug }, 201);
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    verifySameOriginCsrf(request);
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'forms:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdateFormSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid form update.');
    }

    const current = await db
      .prepare(`SELECT * FROM form_definitions WHERE id = ? LIMIT 1`)
      .bind(parsed.data.id)
      .first<{
        id: string;
        name: string;
        description: string;
        status: string;
        thank_you_path: string;
        notification_recipients_json: string;
        send_confirmation_email: number;
        allow_file_uploads: number;
      }>();
    if (!current) {
      throw new AppError('NOT_FOUND', 'Form definition not found.', 404, true);
    }

    await db
      .prepare(
        `UPDATE form_definitions
         SET name = ?, description = ?, status = ?, thank_you_path = ?,
             notification_recipients_json = ?, send_confirmation_email = ?,
             allow_file_uploads = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        parsed.data.name ? sanitizePlainText(parsed.data.name) : current.name,
        parsed.data.description !== undefined ? sanitizePlainText(parsed.data.description) : current.description,
        parsed.data.status ?? current.status,
        parsed.data.thank_you_path ?? current.thank_you_path,
        parsed.data.notification_recipients
          ? JSON.stringify(parsed.data.notification_recipients)
          : current.notification_recipients_json,
        parsed.data.send_confirmation_email !== undefined
          ? parsed.data.send_confirmation_email
            ? 1
            : 0
          : current.send_confirmation_email,
        parsed.data.allow_file_uploads !== undefined
          ? parsed.data.allow_file_uploads
            ? 1
            : 0
          : current.allow_file_uploads,
        nowIso(),
        current.id,
      )
      .run();

    if (parsed.data.fields) {
      await db.prepare(`DELETE FROM form_fields WHERE form_id = ?`).bind(current.id).run();
      for (const [idx, f] of parsed.data.fields.entries()) {
        await db
          .prepare(
            `INSERT INTO form_fields (
               id, form_id, name, label, field_type, required, placeholder,
               help_text, options_json, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            generateId('fld'),
            current.id,
            f.name,
            sanitizePlainText(f.label),
            f.field_type,
            f.required ? 1 : 0,
            sanitizePlainText(f.placeholder),
            sanitizePlainText(f.help_text),
            JSON.stringify(f.options),
            f.sort_order || (idx + 1) * 10,
          )
          .run();
      }
    }

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'form.updated',
      resourceType: 'form_definition',
      resourceId: current.id,
      metadata: { status: parsed.data.status ?? current.status },
      ipHash,
    });

    return jsonResponse({ ok: true, id: current.id });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
