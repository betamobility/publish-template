import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchComments, createComment, resolveComment, type Comment } from '../lib/comments';

interface Props {
  projectId: string;
}

interface Selection {
  blockId: string;
  text: string;
  contentHash?: string;
}

export default function CommentSidebar({ projectId }: Props) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [activeBlock, setActiveBlock] = useState<string | null>(null);
  const [activeQuote, setActiveQuote] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectionPopup, setSelectionPopup] = useState<{ x: number; y: number; selection: Selection } | null>(null);
  const [collapsed, setCollapsed] = useState(true);
  const popupRef = useRef<HTMLDivElement>(null);

  const loadComments = useCallback(async () => {
    try {
      const data = await fetchComments(projectId);
      setComments(data);
      setError(null);
    } catch {
      setError('Kommentarer er midlertidig utilgjengelige');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  useEffect(() => {
    function handleMouseUp(e: MouseEvent) {
      if (popupRef.current?.contains(e.target as Node)) return;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setSelectionPopup(null);
        return;
      }

      const range = sel.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const element = container.nodeType === Node.TEXT_NODE ? container.parentElement : container as HTMLElement;
      const block = element?.closest('[data-block-id]') as HTMLElement | null;

      if (!block) {
        setSelectionPopup(null);
        return;
      }

      const blockId = block.getAttribute('data-block-id')!;
      const contentHash = block.getAttribute('data-content-hash') || undefined;
      const text = sel.toString().trim();

      const rect = range.getBoundingClientRect();
      setSelectionPopup({
        x: rect.left + rect.width / 2,
        y: rect.top - 8,
        selection: { blockId, text, contentHash },
      });
    }

    const content = document.querySelector('.main');
    content?.addEventListener('mouseup', handleMouseUp as EventListener);
    return () => content?.removeEventListener('mouseup', handleMouseUp as EventListener);
  }, []);

  function handleStartComment() {
    if (!selectionPopup) return;
    const { blockId, text } = selectionPopup.selection;
    setActiveBlock(blockId);
    setActiveQuote(text);
    setSelectionPopup(null);
    setCollapsed(false);
    window.getSelection()?.removeAllRanges();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBlock || !newComment.trim()) return;

    const blockEl = document.querySelector(`[data-block-id="${activeBlock}"]`);
    const contentHash = blockEl?.getAttribute('data-content-hash') || undefined;

    try {
      const comment = await createComment({
        project_id: projectId,
        block_id: activeBlock,
        content_hash: contentHash,
        quoted_text: activeQuote || undefined,
        body: newComment.trim(),
      });
      setComments(prev => [...prev, comment]);
      setNewComment('');
      setActiveQuote(null);
      setActiveBlock(null);
    } catch {
      setError('Kunne ikke legge til kommentar');
    }
  }

  async function handleResolve(id: string, resolved: boolean) {
    try {
      const updated = await resolveComment(id, resolved);
      setComments(prev => prev.map(c => c.id === id ? updated : c));
    } catch {
      setError('Kunne ikke oppdatere kommentar');
    }
  }

  const grouped = comments.reduce<Record<string, Comment[]>>((acc, c) => {
    if (!showResolved && c.resolved) return acc;
    (acc[c.block_id] = acc[c.block_id] || []).push(c);
    return acc;
  }, {});

  const activeComments = activeBlock ? (grouped[activeBlock] || []) : [];
  const hasComments = Object.keys(grouped).length > 0;

  return (
    <>
      {selectionPopup && (
        <div
          ref={popupRef}
          className="selection-popup"
          style={{
            position: 'fixed',
            left: `${selectionPopup.x}px`,
            top: `${selectionPopup.y}px`,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <button onClick={handleStartComment} className="selection-popup-btn">
            Kommenter
          </button>
        </div>
      )}

      <button className="comment-tab" onClick={() => setCollapsed(c => !c)}>
        <span>{collapsed ? '💬' : '✕'}</span>
        {collapsed && comments.filter(c => !c.resolved).length > 0 && (
          <span className="comment-badge">{comments.filter(c => !c.resolved).length}</span>
        )}
      </button>

      {!collapsed && (
        <aside className="comment-sidebar">
          <div className="sidebar-header">
            <h3>Kommentarer</h3>
            <label className="toggle-resolved">
              <input
                type="checkbox"
                checked={showResolved}
                onChange={e => setShowResolved(e.target.checked)}
              />
              <span>Vis løste</span>
            </label>
          </div>

          {error && <div className="comment-error">{error}</div>}

          {loading && <p className="comment-loading">Laster...</p>}

          {!loading && !hasComments && !activeBlock && (
            <p className="comment-empty">Marker tekst for å legge til en kommentar.</p>
          )}

          {activeBlock && (
            <div className="comment-thread">
              <div className="thread-header">
                <span className="block-ref">{activeBlock}</span>
                <button className="close-thread" onClick={() => { setActiveBlock(null); setActiveQuote(null); }}>×</button>
              </div>

              {activeQuote && (
                <>
                  <blockquote className="comment-quote">{activeQuote}</blockquote>
                  <form onSubmit={handleSubmit} className="comment-form">
                    <textarea
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                      placeholder="Skriv en kommentar..."
                      rows={3}
                      autoFocus
                    />
                    <button type="submit" disabled={!newComment.trim()}>
                      Send
                    </button>
                  </form>
                </>
              )}

              {activeComments.map(comment => (
                <div key={comment.id} className={`comment ${comment.resolved ? 'resolved' : ''}`}>
                  {comment.quoted_text && (
                    <blockquote className="comment-quote">{comment.quoted_text}</blockquote>
                  )}
                  <div className="comment-meta">
                    <span className="comment-author">{comment.author_name}</span>
                    <time className="comment-time">
                      {new Date(comment.created_at).toLocaleDateString('no-NO')}
                    </time>
                  </div>
                  <p className="comment-body">{comment.body}</p>
                  <button
                    className="resolve-btn"
                    onClick={() => handleResolve(comment.id, !comment.resolved)}
                  >
                    {comment.resolved ? 'Gjenåpne' : 'Merk som løst'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {!activeBlock && hasComments && (
            <div className="all-threads">
              {Object.entries(grouped).map(([blockId, blockComments]) => (
                <button
                  key={blockId}
                  className="thread-preview"
                  onClick={() => setActiveBlock(blockId)}
                >
                  <span className="preview-block">{blockId}</span>
                  <span className="preview-count">{blockComments.length}</span>
                  <span className="preview-latest">
                    {blockComments[blockComments.length - 1].quoted_text
                      ? `"${blockComments[blockComments.length - 1].quoted_text!.slice(0, 40)}..." `
                      : ''}
                    {blockComments[blockComments.length - 1].body.slice(0, 60)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>
      )}
    </>
  );
}
