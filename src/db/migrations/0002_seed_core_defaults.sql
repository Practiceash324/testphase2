-- ============================================================================
-- Migration: 0002_seed_core_defaults.sql
-- Purpose: Idempotent system roles, permissions, default form templates,
--          tool registry entries, and safe public site settings.
-- Note: Contains ZERO credentials, ZERO passwords, and ZERO fake leads.
-- ============================================================================

INSERT OR IGNORE INTO roles (id, slug, name, description, is_system) VALUES
  ('role_owner', 'owner', 'Owner', 'Full platform control including security, team, and owner-only settings.', 1),
  ('role_admin', 'admin', 'Admin', 'Broad operational control excluding owner-only security transfers.', 1),
  ('role_editor', 'editor', 'Editor', 'Manage blog posts, page content, SEO metadata, and media assets.', 1),
  ('role_lead_manager', 'lead_manager', 'Lead Manager', 'View, update, assign, note, and export permitted leads and enquiries.', 1),
  ('role_moderator', 'moderator', 'Moderator', 'Moderate comments and review reported submissions.', 1),
  ('role_analyst', 'analyst', 'Analyst', 'Read-only access to analytics summaries and conversion trends.', 1);

INSERT OR IGNORE INTO permissions (id, key, description, module) VALUES
  ('perm_overview_read', 'overview:read', 'View admin dashboard overview', 'overview'),
  ('perm_forms_read', 'forms:read', 'View forms and definitions', 'forms'),
  ('perm_forms_write', 'forms:write', 'Create and edit form definitions and fields', 'forms'),
  ('perm_leads_read', 'leads:read', 'View enquiries and leads', 'leads'),
  ('perm_leads_write', 'leads:write', 'Update lead statuses, assignments, and notes', 'leads'),
  ('perm_leads_export', 'leads:export', 'Export authorized lead records', 'leads'),
  ('perm_blog_read', 'blog:read', 'View blog posts, categories, and tags', 'blog'),
  ('perm_blog_write', 'blog:write', 'Create, edit, publish, and archive posts', 'blog'),
  ('perm_comments_moderate', 'comments:moderate', 'Approve, reject, or mark comments as spam', 'comments'),
  ('perm_pages_write', 'pages:write', 'Edit page sections respecting lock states', 'pages'),
  ('perm_pages_lock', 'pages:lock', 'Lock or unlock section design and content', 'pages'),
  ('perm_media_read', 'media:read', 'Browse media library', 'media'),
  ('perm_media_write', 'media:write', 'Upload, replace, and edit media metadata', 'media'),
  ('perm_seo_write', 'seo:write', 'Manage SEO metadata and redirects', 'seo'),
  ('perm_nav_write', 'navigation:write', 'Manage header and footer navigation', 'navigation'),
  ('perm_newsletter_manage', 'newsletter:manage', 'View and manage newsletter subscribers', 'newsletter'),
  ('perm_analytics_read', 'analytics:read', 'View analytics summaries', 'analytics'),
  ('perm_tracking_write', 'tracking:write', 'Configure consent-gated tracking settings', 'tracking'),
  ('perm_tools_write', 'tools:write', 'Manage marketing tool visibility and settings', 'tools'),
  ('perm_team_manage', 'team:manage', 'Invite users and manage role assignments', 'team'),
  ('perm_integrations_write', 'integrations:write', 'Manage integration settings', 'integrations'),
  ('perm_security_manage', 'security:manage', 'Inspect audit logs and manage security settings', 'security'),
  ('perm_settings_write', 'settings:write', 'Update website settings', 'settings');

-- Owner receives all permissions
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_owner', id FROM permissions;

-- Admin receives broad management permissions (excludes security:manage & pages:lock reserve)
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_admin', id FROM permissions
WHERE key NOT IN ('security:manage', 'pages:lock');

-- Editor
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_editor', id FROM permissions
WHERE key IN ('overview:read', 'blog:read', 'blog:write', 'pages:write', 'media:read', 'media:write', 'seo:write');

-- Lead Manager
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_lead_manager', id FROM permissions
WHERE key IN ('overview:read', 'forms:read', 'leads:read', 'leads:write', 'leads:export', 'newsletter:manage');

-- Moderator
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_moderator', id FROM permissions
WHERE key IN ('overview:read', 'blog:read', 'comments:moderate');

-- Analyst (read-only)
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_analyst', id FROM permissions
WHERE key IN ('overview:read', 'analytics:read');

-- 5 default form templates (Master Prompt Section 9 & Phase 5)
INSERT OR IGNORE INTO form_definitions (id, slug, name, description, status, thank_you_path, send_confirmation_email) VALUES
  ('form_contact', 'contact', 'Contact Enquiry', 'General contact enquiries from the public website.', 'active', '/thank-you/contact/', 1),
  ('form_consultation', 'consultation', 'Consultation Request', 'Strategy, performance marketing, and tracking consulting requests.', 'active', '/thank-you/consultation/', 1),
  ('form_training', 'training', 'Training Enquiry', 'Individual and corporate digital marketing training enquiries.', 'active', '/thank-you/training/', 1),
  ('form_course_reg', 'course-registration', 'Course Registration', 'Course cohort registration requests.', 'draft', '/thank-you/training/', 1),
  ('form_newsletter', 'newsletter', 'Newsletter Signup', 'Email updates for guides and tutorials.', 'active', '/thank-you/newsletter/', 0);

-- Core contact form fields
INSERT OR IGNORE INTO form_fields (id, form_id, name, label, field_type, required, placeholder, sort_order) VALUES
  ('fld_contact_name', 'form_contact', 'full_name', 'Full name', 'text', 1, 'Your full name', 10),
  ('fld_contact_email', 'form_contact', 'email', 'Email address', 'email', 1, 'you@example.com', 20),
  ('fld_contact_topic', 'form_contact', 'topic', 'Enquiry type', 'dropdown', 1, '', 30),
  ('fld_contact_message', 'form_contact', 'message', 'Message', 'textarea', 1, 'Briefly describe your goals or question.', 40),
  ('fld_contact_utm_source', 'form_contact', 'utm_source', 'UTM Source', 'hidden_attribution', 0, '', 90);

-- Initial Phase 7 tool registry
INSERT OR IGNORE INTO tools_config (id, slug, name, category, description, enabled, sort_order) VALUES
  ('tool_utm', 'utm-builder', 'UTM Builder', 'attribution', 'Create standardized campaign URLs with UTM parameters.', 1, 10),
  ('tool_roas', 'roas-calculator', 'ROAS Calculator', 'calculator', 'Compute Return on Ad Spend and break-even targets.', 1, 20),
  ('tool_cpc', 'cpc-calculator', 'CPC Calculator', 'calculator', 'Estimate Cost Per Click, CTR, and traffic volume.', 1, 30),
  ('tool_planner', 'campaign-planner', 'Campaign Planning Utility', 'planning', 'Project clicks, leads, CPL, and required ad budget.', 1, 40);

-- Safe default settings (NEVER place API keys or secrets here)
INSERT OR IGNORE INTO site_settings (key, value_json, category, is_public) VALUES
  ('site_brand_name', '"Ashish Mishra"', 'general', 1),
  ('site_theme_preset', '"editorial-precision"', 'design', 1),
  ('tracking_consent_required', 'true', 'tracking', 1),
  ('academy_subdomain', '"academy.ashishmishra.com"', 'future_lms', 0);
