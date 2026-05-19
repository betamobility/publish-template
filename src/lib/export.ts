import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { loadManifest } from './manifest';

interface AssembleOptions {
  includeToc?: boolean;
  contentDir?: string;
}

interface AssembledDocument {
  html: string;
  filename: string;
  title: string;
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeStringify, { allowDangerousHtml: true });

function stripFrontmatter(markdown: string): string {
  if (!markdown.startsWith('---')) return markdown;
  const end = markdown.indexOf('---', 3);
  if (end === -1) return markdown;
  return markdown.slice(end + 3).trimStart();
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractHeadings(html: string): Array<{ id: string; text: string; level: number }> {
  const headings: Array<{ id: string; text: string; level: number }> = [];
  const regex = /<h([1-3])[^>]*>(.*?)<\/h[1-3]>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const level = parseInt(match[1]);
    const text = match[2].replace(/<[^>]+>/g, '').trim();
    const id = slugify(text);
    headings.push({ id, text, level });
  }
  return headings;
}

function buildTocHtml(sections: Array<{ title: string; headings: Array<{ id: string; text: string; level: number }> }>): string {
  let toc = '<nav class="toc"><h2>Innhold</h2><ol>';
  for (const section of sections) {
    toc += `<li><a href="#section-${slugify(section.title)}">${escapeHtml(section.title)}</a>`;
    const subheadings = section.headings.filter(h => h.level === 2);
    if (subheadings.length > 0) {
      toc += '<ol>';
      for (const h of subheadings) {
        toc += `<li><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`;
      }
      toc += '</ol>';
    }
    toc += '</li>';
  }
  toc += '</ol></nav>';
  return toc;
}

const PRINT_STYLES = `
  @page {
    size: A4;
    margin: 2.5cm 2cm;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Arial', 'Helvetica Neue', sans-serif;
    font-size: 11pt;
    line-height: 1.6;
    color: #1a1a1a;
    background: white;
  }
  .doc-header {
    margin-bottom: 2rem;
    padding-bottom: 1.5rem;
    border-bottom: 2px solid #1a1a1a;
  }
  .doc-header h1 {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 24pt;
    font-weight: 400;
    line-height: 1.2;
    margin-bottom: 0.5rem;
  }
  .doc-header .subtitle {
    font-size: 13pt;
    color: #666;
    font-weight: 300;
  }
  .toc {
    page-break-after: always;
    margin-top: 2rem;
  }
  .toc h2 {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 18pt;
    font-weight: 400;
    margin-bottom: 1rem;
  }
  .toc ol {
    list-style: none;
    padding-left: 0;
  }
  .toc > ol > li {
    margin-bottom: 0.5rem;
  }
  .toc > ol > li > a {
    font-size: 12pt;
    font-weight: 500;
  }
  .toc ol ol {
    padding-left: 1.5rem;
    margin-top: 0.25rem;
  }
  .toc ol ol li {
    margin-bottom: 0.2rem;
  }
  .toc ol ol a {
    font-size: 10pt;
    color: #666;
  }
  .toc a {
    color: #1a1a1a;
    text-decoration: none;
  }
  section.doc-section {
    page-break-before: always;
  }
  section.doc-section:first-of-type {
    page-break-before: avoid;
  }
  h1, h2, h3 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: 400;
    page-break-after: avoid;
  }
  h1 { font-size: 20pt; margin-top: 0; margin-bottom: 0.75rem; }
  h2 { font-size: 16pt; margin-top: 1.5rem; margin-bottom: 0.5rem; }
  h3 { font-size: 13pt; margin-top: 1.25rem; margin-bottom: 0.4rem; }
  p, ul, ol, blockquote, pre { margin-bottom: 0.75rem; }
  ul, ol { padding-left: 1.5rem; }
  li { margin-bottom: 0.2rem; }
  blockquote {
    border-left: 3px solid #ccc;
    padding-left: 1rem;
    color: #666;
    margin-left: 0;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    margin-bottom: 1rem;
    font-size: 10pt;
  }
  th, td {
    padding: 0.5rem 0.75rem;
    border: 1px solid #ddd;
    text-align: left;
  }
  th {
    font-weight: 600;
    background: #f5f5f5;
  }
  pre {
    background: #f5f5f5;
    padding: 0.75rem 1rem;
    border-radius: 4px;
    overflow-x: auto;
    font-size: 9pt;
  }
  code {
    font-family: 'Courier New', monospace;
    font-size: 0.9em;
  }
  a { color: #1a1a1a; text-decoration: underline; }
`;

export async function assembleDocument(options: AssembleOptions = {}): Promise<AssembledDocument> {
  const { includeToc = false } = options;
  const contentDir = options.contentDir || join(process.cwd(), 'src', 'content');
  const manifest = loadManifest(contentDir);

  const sectionPaths = manifest.sections
    ? manifest.sections.map(s => s.path)
    : [];

  const sectionsData: Array<{ title: string; html: string; headings: Array<{ id: string; text: string; level: number }> }> = [];

  for (const sectionPath of sectionPaths) {
    const mdPath = join(contentDir, 'sections', `${sectionPath}.md`);
    if (!existsSync(mdPath)) continue;

    const raw = readFileSync(mdPath, 'utf-8');
    const markdown = stripFrontmatter(raw);
    const result = await processor.process(markdown);
    const html = String(result);
    const headings = extractHeadings(html);

    const manifestEntry = manifest.sections?.find(s => s.path === sectionPath);
    const title = manifestEntry?.title || sectionPath;

    sectionsData.push({ title, html, headings });
  }

  const filename = slugify(manifest.title);

  let bodyHtml = '';

  bodyHtml += '<div class="doc-header">';
  bodyHtml += `<h1>${escapeHtml(manifest.title)}</h1>`;
  if (manifest.subtitle) {
    bodyHtml += `<p class="subtitle">${escapeHtml(manifest.subtitle)}</p>`;
  }
  bodyHtml += '</div>';

  if (includeToc && sectionsData.length > 0) {
    bodyHtml += buildTocHtml(sectionsData);
  }

  for (const section of sectionsData) {
    const sectionId = `section-${slugify(section.title)}`;
    bodyHtml += `<section class="doc-section" id="${sectionId}">`;
    bodyHtml += section.html;
    bodyHtml += '</section>';
  }

  const html = `<!DOCTYPE html>
<html lang="${manifest.language || 'no'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(manifest.title)}</title>
<style>${PRINT_STYLES}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

  return { html, filename, title: manifest.title };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
