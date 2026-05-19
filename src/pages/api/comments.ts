import type { APIRoute } from 'astro';
import { verify, COOKIE_NAME } from '../../middleware';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.SUPABASE_URL || '';
const supabaseKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getSupabase() {
  if (!supabaseUrl || !supabaseKey) {
    return null;
  }
  return createClient(supabaseUrl, supabaseKey);
}

function getAuth(request: Request): { name: string; role: string } | null {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  return verify(match[1]);
}

export const GET: APIRoute = async ({ request, url }) => {
  const auth = getAuth(request);
  if (!auth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const projectId = url.searchParams.get('project_id');
  const blockId = url.searchParams.get('block_id');
  const page = url.searchParams.get('page');

  if (!projectId) {
    return new Response(JSON.stringify({ error: 'project_id required' }), { status: 400 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return new Response(JSON.stringify([]), { headers: { 'Content-Type': 'application/json' } });
  }
  let query = supabase
    .from('comments')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true });

  if (blockId) {
    query = query.eq('block_id', blockId);
  }

  const { data, error } = await query;

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const POST: APIRoute = async ({ request }) => {
  const auth = getAuth(request);
  if (!auth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const body = await request.json();
  const { project_id, block_id, content_hash, quoted_text, body: commentBody } = body;

  if (!project_id || !block_id || !commentBody) {
    return new Response(
      JSON.stringify({ error: 'project_id, block_id, and body are required' }),
      { status: 400 },
    );
  }

  const supabase = getSupabase();
  if (!supabase) {
    return new Response(JSON.stringify({ error: 'Comments not configured' }), { status: 503 });
  }
  const { data, error } = await supabase
    .from('comments')
    .insert({
      project_id,
      block_id,
      content_hash: content_hash || null,
      quoted_text: quoted_text || null,
      author_name: auth.name,
      author_role: auth.role,
      body: commentBody,
    })
    .select()
    .single();

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const PATCH: APIRoute = async ({ request }) => {
  const auth = getAuth(request);
  if (!auth) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const body = await request.json();
  const { id, resolved } = body;

  if (!id || typeof resolved !== 'boolean') {
    return new Response(
      JSON.stringify({ error: 'id and resolved are required' }),
      { status: 400 },
    );
  }

  const supabase = getSupabase();
  if (!supabase) {
    return new Response(JSON.stringify({ error: 'Comments not configured' }), { status: 503 });
  }
  const { data, error } = await supabase
    .from('comments')
    .update({
      resolved,
      resolved_by: resolved ? auth.name : null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json' },
  });
};
