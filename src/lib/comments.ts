export interface Comment {
  id: string;
  project_id: string;
  block_id: string;
  content_hash: string | null;
  quoted_text: string | null;
  author_name: string;
  author_role: 'client' | 'partner';
  body: string;
  resolved: boolean;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

const BASE = '/api/comments';

export async function fetchComments(projectId: string, blockId?: string): Promise<Comment[]> {
  const params = new URLSearchParams({ project_id: projectId });
  if (blockId) params.set('block_id', blockId);

  const res = await fetch(`${BASE}?${params}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch comments: ${res.status}`);
  }
  return res.json();
}

export async function createComment(data: {
  project_id: string;
  block_id: string;
  content_hash?: string;
  quoted_text?: string;
  body: string;
}): Promise<Comment> {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    throw new Error(`Failed to create comment: ${res.status}`);
  }
  return res.json();
}

export async function resolveComment(id: string, resolved: boolean): Promise<Comment> {
  const res = await fetch(BASE, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, resolved }),
  });
  if (!res.ok) {
    throw new Error(`Failed to resolve comment: ${res.status}`);
  }
  return res.json();
}
