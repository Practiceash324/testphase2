export interface Item { title: string; text: string; href?: string }
export interface Block { heading: string; intro?: string; items: Item[] }
export interface Page { path: string; title: string; description: string; blocks: Block[] }

const i = (title: string, text: string, href?: string): Item => ({ title, text, href });
const todo = (what: string) => `[Placeholder: ${what}]`;

export const expertise: Block = { heading: 'Expertise', items: [
  i('Paid media', 'Google Ads and Meta Ads.'),
  i('Organic and content', 'SEO, social media, content and email marketing.'),
  i('Web and analytics', 'Website creation, GA4, Google Tag Manager and Search Console.'),
  i('Tracking', 'Ecommerce and lead tracking, conversion tracking, Meta Pixel, Conversions API and server-side tracking.'),
]};
export const services: Block = { heading: 'Services', items: [
  i('Google Ads', 'Campaign planning, setup and optimisation with conversion measurement.', '/services/google-ads/'),
  i('Meta Ads', 'Campaigns supported by Pixel and Conversions API measurement.', '/services/meta-ads/'),
  i('Advanced tracking', 'Ecommerce and lead measurement, including server-side tracking.', '/services/advanced-tracking/'),
  i('Consulting', 'Reviews and guidance on marketing and measurement.', '/services/consulting/'),
]};
export const training: Block = { heading: 'Training', intro: 'Over 5,000 learners trained online and offline.', items: [
  i('Courses', 'Practical digital and performance marketing learning.', '/training/courses/'),
  i('Corporate training', 'Sessions shaped around a team’s goals.', '/training/corporate/'),
]};
export const caseStudies: Block = { heading: 'Case studies', items: [i('Case study', todo('verified project, approach and outcome'))] };
export const testimonials: Block = { heading: 'Testimonials', items: [i('Testimonial', todo('genuine quote, name and permission'))] };
export const blogPreviews: Block = { heading: 'From the blog', items: [i('Article', todo('first published article'), '/blog/')] };

const experience: Block = { heading: 'Experience', items: [
  i('NDMIT', '4+ years of professional experience.'),
  i('Training', '5,000+ learners trained online and offline.'),
  i('Role and dates', todo('titles, dates and responsibilities')),
]};
const list = (heading: string, ...titles: string[]): Block => ({ heading, items: titles.map((t) => i(t, todo(`details for ${t.toLowerCase()}`))) });
const p = (path: string, title: string, description: string, ...blocks: Block[]): Page => ({ path, title, description, blocks });
const legal = (path: string, title: string) => p(path, title, `${title} for this website.`, list(title, 'Reviewed legal text'));

export const pages: Page[] = [
  p('about', 'About', 'About Ashish Mishra, trainer and consultant.', experience, expertise),
  p('experience', 'Experience', 'Professional background and training experience.', experience),
  p('expertise', 'Expertise', 'Marketing, analytics and tracking skills.', expertise),
  p('services', 'Services', 'Performance marketing and measurement services.', services),
  p('services/google-ads', 'Google Ads', 'Google Ads support with conversion tracking.', list('What this covers', 'Account review', 'Campaign setup', 'Conversion tracking')),
  p('services/meta-ads', 'Meta Ads', 'Meta Ads support with Pixel and Conversions API.', list('What this covers', 'Campaign planning', 'Creative testing', 'Pixel and Conversions API')),
  p('services/advanced-tracking', 'Advanced tracking', 'Ecommerce, lead and server-side tracking.', list('What this covers', 'Ecommerce tracking', 'Lead tracking', 'Server-side tracking')),
  p('services/consulting', 'Consulting', 'Marketing and measurement consulting.', list('How it works', 'Discovery', 'Audit', 'Recommendations')),
  p('training', 'Training', 'Digital and performance marketing training.', training),
  p('training/courses', 'Courses', 'Digital marketing courses.', list('Courses', 'Course syllabus', 'Schedule and format')),
  p('training/corporate', 'Corporate training', 'Marketing training for teams.', list('For teams', 'Topics', 'Delivery format')),
  p('case-studies', 'Case studies', 'Verified project case studies.', caseStudies),
  p('blog', 'Blog', 'Articles and technical tutorials.', blogPreviews),
  p('tools', 'Tools', 'Marketing calculators and utilities.', { heading: 'Coming soon', items: ['UTM builder','ROAS calculator','CPC calculator','Campaign planner'].map((t) => i(t, 'Not available yet.')) }),
  p('resources', 'Resources', 'Educational marketing resources.', list('Resources', 'Guides and checklists')),
  p('contact', 'Contact', 'Contact Ashish Mishra.', list('Get in touch', 'Email and phone', 'Enquiry form')),
  legal('privacy-policy', 'Privacy policy'), legal('terms', 'Terms'), legal('disclaimer', 'Disclaimer'),
];
