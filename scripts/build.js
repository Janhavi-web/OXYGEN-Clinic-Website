const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

const REQUIRED_FILES = [
  'public/index.html',
  'public/styles.css',
  'public/app.js',
  'public/logo.svg',
  'lib/seed.js',
  'lib/store.js',
  'lib/apiRouter.js',
  'api/index.js',
  'netlify/functions/api.js',
  'server.js',
  'vercel.json',
  'netlify.toml',
];

const JS_FILES = [
  'server.js',
  'lib/seed.js',
  'lib/store.js',
  'lib/apiRouter.js',
  'api/index.js',
  'netlify/functions/api.js',
  'public/app.js',
];

for (const rel of REQUIRED_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    console.error(`Build failed: missing required file ${rel}`);
    process.exit(1);
  }
}

for (const rel of JS_FILES) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'inherit' });
}

const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
if (!html.includes('<meta name="description"') || !html.includes('/logo.svg')) {
  console.error('Build failed: index.html missing SEO metadata or logo reference.');
  process.exit(1);
}

console.log('OXYGEN production build verification passed:');
console.log(`- Verified ${REQUIRED_FILES.length} required files and deployment manifests`);
console.log(`- Checked syntax across ${JS_FILES.length} JavaScript modules`);
console.log('- Confirmed static assets in public/ ready for Vercel, Netlify, or Node hosting');
