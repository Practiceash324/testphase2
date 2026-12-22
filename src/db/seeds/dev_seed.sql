-- ============================================================================
-- Local-only Development Seed (NEVER run against production D1!)
-- Usage: npx wrangler d1 execute ashish-mishra-db --local --file=src/db/seeds/dev_seed.sql
-- Contains zero real credentials, zero real client names, zero personal emails.
-- ============================================================================

INSERT OR IGNORE INTO blog_categories (id, slug, name, description) VALUES
  ('cat_tracking', 'advanced-tracking', 'Advanced Tracking', 'GA4, GTM, ecommerce, lead tracking, and server-side tutorials.'),
  ('cat_paid_ads', 'performance-marketing', 'Performance Marketing', 'Google Ads and Meta Ads execution notes.');

INSERT OR IGNORE INTO blog_tags (id, slug, name) VALUES
  ('tag_ga4', 'ga4', 'GA4'),
  ('tag_gtm', 'gtm', 'GTM'),
  ('tag_google_ads', 'google-ads', 'Google Ads');

INSERT OR IGNORE INTO blog_posts (id, slug, source_type, title, excerpt, content_markdown, status, category_id, allow_comments) VALUES
  (
    'post_dev_sample_1',
    'sample-draft-ga4-lead-tracking-checklist',
    'd1',
    '[Dev Sample] GA4 Lead-Tracking Checklist',
    'Local development draft used to verify database queries and admin listing views.',
    '## Purpose\n\nLocal sample record only. Replace with verified editorial content before production.',
    'draft',
    'cat_tracking',
    1
  );
