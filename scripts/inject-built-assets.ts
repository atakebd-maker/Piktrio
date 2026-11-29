import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const distIndexPath = path.join(distDir, 'index.html');

if (!fs.existsSync(distIndexPath)) {
  console.error('[Inject Assets] dist/index.html not found. Run vite build first.');
  process.exit(1);
}

const distIndexHtml = fs.readFileSync(distIndexPath, 'utf-8');

// Extract Vite-generated module script, modulepreload links, and stylesheet links from dist/index.html
const scriptMatches = distIndexHtml.match(/<script\s+type="module"[^>]*src="\/assets\/[^"]+"[^>]*><\/script>/g) || [];
const modulePreloadMatches = distIndexHtml.match(/<link\s+rel="modulepreload"[^>]*href="\/assets\/[^"]+"[^>]*>/g) || [];
const stylesheetMatches = distIndexHtml.match(/<link\s+rel="stylesheet"[^>]*href="\/assets\/[^"]+"[^>]*>/g) || [];

const injectedHeadAssets = [...stylesheetMatches, ...modulePreloadMatches, ...scriptMatches].join('\n    ');

if (scriptMatches.length === 0 || stylesheetMatches.length === 0) {
  console.warn('[Inject Assets] Warning: Expected Vite asset tags not found in dist/index.html');
}

function walkHtmlFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkHtmlFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      results.push(fullPath);
    }
  }
  return results;
}

const targetFiles = [
  ...walkHtmlFiles(path.join(distDir, 'prompt')),
  ...walkHtmlFiles(path.join(distDir, 'blog')),
];

let updatedCount = 0;

for (const filePath of targetFiles) {
  let html = fs.readFileSync(filePath, 'utf-8');

  // Remove raw Vite dev entrypoint script (/src/main.tsx) which fails in production builds
  html = html.replace(/<script\s+type="module"\s+src="\/src\/main\.tsx"\s*><\/script>\s*/g, '');

  // Avoid duplicate injection if re-run
  if (!html.includes('/assets/index-') && injectedHeadAssets) {
    html = html.replace('</head>', `    ${injectedHeadAssets}\n  </head>`);
  }

  fs.writeFileSync(filePath, html, 'utf-8');
  updatedCount++;
}

console.log(
  `[Inject Assets] Injected built Vite CSS & JS bundles into ${updatedCount} pre-rendered HTML files in dist/.`
);
