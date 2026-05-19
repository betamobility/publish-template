import type { APIRoute } from 'astro';
import { existsSync } from 'node:fs';
import { verify, COOKIE_NAME } from '../../../middleware';
import { assembleDocument } from '../../../lib/export';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium-min';

function getAuth(request: Request): { name: string; role: string } | null {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  return verify(match[1]);
}

async function getBrowser() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const executablePath = await chromium.executablePath(
      'https://github.com/Sparticuz/chromium/releases/download/v148.0.0/chromium-v148.0.0-pack.x64.tar'
    );
    return puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath,
      headless: true,
    });
  }

  const localPaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
  ];
  const localPath = localPaths.find(p => existsSync(p));
  if (!localPath) throw new Error('No local Chrome found');

  return puppeteer.launch({
    executablePath: localPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
}

export const GET: APIRoute = async ({ request }) => {
  const auth = getAuth(request);
  if (!auth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  let browser;
  try {
    const { html, filename } = await assembleDocument({ includeToc: true });

    browser = await getBrowser();
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '2cm',
        bottom: '2cm',
        left: '2.5cm',
        right: '2.5cm',
      },
    });

    return new Response(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}.pdf"`,
      },
    });
  } catch (err) {
    console.error('PDF export failed:', err);
    return new Response(JSON.stringify({ error: 'PDF generation failed' }), { status: 500 });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
};
