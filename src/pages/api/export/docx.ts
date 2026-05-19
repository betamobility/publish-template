import type { APIRoute } from 'astro';
import { verify, COOKIE_NAME } from '../../../middleware';
import { assembleDocument } from '../../../lib/export';
import HTMLtoDOCX from '@turbodocx/html-to-docx';

function getAuth(request: Request): { name: string; role: string } | null {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  return verify(match[1]);
}

export const GET: APIRoute = async ({ request }) => {
  const auth = getAuth(request);
  if (!auth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const { html, filename } = await assembleDocument();

    const docxBuffer = await HTMLtoDOCX(html, null, {
      table: { row: { cantSplit: true } },
      footer: true,
      pageNumber: true,
    });

    return new Response(docxBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}.docx"`,
      },
    });
  } catch (err) {
    console.error('DOCX export failed:', err);
    return new Response(JSON.stringify({ error: 'Export failed' }), { status: 500 });
  }
};
