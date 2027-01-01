import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const baseUrl = 'https://mlopsde.me';
const today = new Date().toISOString().slice(0, 10);

const EXCLUDED_FILES = new Set([
  'dashboard.html',
  'admin.html',
  'login.html',
  'console.html',
  'docs-redirect.html',
  'roadmap-redirect.html',
  'thankyou.html',
  '404.html',
  '500.html',
]);

const ROUTE_META = {
  '/': { changefreq: 'daily', priority: '1.0' },
  '/docs': { changefreq: 'weekly', priority: '0.9' },
  '/benchmarks': { changefreq: 'weekly', priority: '0.9' },
  '/pricing': { changefreq: 'weekly', priority: '0.9' },
  '/demo': { changefreq: 'weekly', priority: '0.9' },
  '/compiler': { changefreq: 'weekly', priority: '0.9' },
  '/workflow': { changefreq: 'weekly', priority: '0.9' },
  '/api-reference': { changefreq: 'weekly', priority: '0.9' },
  '/blog': { changefreq: 'weekly', priority: '0.8' },
  '/about': { changefreq: 'weekly', priority: '0.8' },
  '/faq': { changefreq: 'monthly', priority: '0.8' },
  '/status': { changefreq: 'hourly', priority: '0.8' },
  '/incidents': { changefreq: 'daily', priority: '0.8' },
  '/alerts': { changefreq: 'daily', priority: '0.8' },
  '/privacy': { changefreq: 'monthly', priority: '0.5' },
  '/terms': { changefreq: 'monthly', priority: '0.5' },
  '/refunds': { changefreq: 'monthly', priority: '0.5' },
  '/dpa': { changefreq: 'monthly', priority: '0.5' },
  '/security': { changefreq: 'monthly', priority: '0.6' },
  '/vs-balena': { changefreq: 'monthly', priority: '0.8' },
};

const routes = [];
for (const entry of fs.readdirSync(frontendDir, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.html') && !EXCLUDED_FILES.has(entry.name)) {
    const route = entry.name === 'index.html' ? '/' : `/${entry.name.replace(/\.html$/, '')}`;
    routes.push(route);
  }
}

const useCasesDir = path.join(frontendDir, 'use-cases');
if (fs.existsSync(useCasesDir)) {
  for (const entry of fs.readdirSync(useCasesDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.html')) {
      routes.push(`/use-cases/${entry.name.replace(/\.html$/, '')}`);
    }
  }
}

routes.sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));

const lines = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...routes.map((route) => {
    const meta = ROUTE_META[route] || (route.startsWith('/use-cases/') ? { changefreq: 'monthly', priority: '0.8' } : { changefreq: 'weekly', priority: '0.7' });
    return `  <url><loc>${baseUrl}${route}</loc><lastmod>${today}</lastmod><changefreq>${meta.changefreq}</changefreq><priority>${meta.priority}</priority></url>`;
  }),
  '</urlset>',
  '',
];

fs.writeFileSync(path.join(frontendDir, 'sitemap.xml'), lines.join('\n'), 'utf8');
console.log(`[generate-sitemap] Wrote ${routes.length} public URLs to frontend/sitemap.xml (${today}).`);
