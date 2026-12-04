import { useEffect, useState } from 'react';
import { loadPageBlocks, savePageBlocks, newBlock, BLOCK_TYPES, PAGE_LABELS, youtubeId } from '../../lib/pageBlocks.js';
import { uploadFile } from '../../lib/storage.js';
import { supabase } from '../../lib/supabase.js';

// Website Pages: build About, Contact, and the bottom of Home from blocks (heading, text, image, video, button, spacer).
export default function PageBlocksSection() {
  const [all, setAll] = useState(null);
  const [page, setPage] = useState('about');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { loadPageBlocks().then(setAll); }, []);

  if (!all) return <p className="muted">Loading pages…</p>;
  const blocks = all[page];

  function update(next) { setAll({ ...all, [page]: next }); }
  function patch(i, data) { update(blocks.map((b, idx) => (idx === i ? { ...b, ...data } : b))); }
  function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const copy = [...blocks];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    update(copy);
  }
  function remove(i) { update(blocks.filter((_, idx) => idx !== i)); }
  function add(type) { update([...blocks, newBlock(type)]); }

  async function uploadImage(i, file) {
    if (!file) return;
    try {
      const path = await uploadFile('gallery', 'pages', file);
      patch(i, { url: supabase.storage.from('gallery').getPublicUrl(path).data.publicUrl });
      setNotice('Image uploaded. Save the page to publish it.');
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function save() {
    setSaving(true);
    const { error } = await supabase.from('settings').upsert({ key: 'page_blocks', value: all, updated_at: new Date().toISOString() });
    setSaving(false);
    setNotice(error ? error.message : 'Saved. The public page is updated.');
  }

  return (
    <section className="section-stack">
      <div className="card2 pages-toolbar">
        <label>Page
          <select value={page} onChange={(e) => setPage(e.target.value)}>
            {Object.entries(PAGE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <div className="row-actions">
          {Object.keys(BLOCK_TYPES).map((t) => (
            <button key={t} className="btn btn-ghost btn-sm" onClick={() => add(t)}>+ {BLOCK_TYPES[t]}</button>
          ))}
        </div>
      </div>

      {blocks.length === 0 && <p className="muted">No blocks yet. Add one above.</p>}

      {blocks.map((b, i) => (
        <div key={b.id || i} className="card2 block-editor">
          <div className="block-editor-head">
            <strong>{BLOCK_TYPES[b.type] || b.type}</strong>
            <div className="row-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} disabled={i === 0}>Up</button>
              <button className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} disabled={i === blocks.length - 1}>Down</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(i)}>Delete</button>
            </div>
          </div>

          {b.type === 'heading' && (
            <div className="form">
              <label>Text<input value={b.text || ''} onChange={(e) => patch(i, { text: e.target.value })} maxLength={200} /></label>
              <label>Level
                <select value={b.level || 2} onChange={(e) => patch(i, { level: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((l) => <option key={l} value={l}>H{l}</option>)}
                </select>
              </label>
            </div>
          )}
          {b.type === 'text' && (
            <label>Paragraph<textarea rows={4} value={b.text || ''} onChange={(e) => patch(i, { text: e.target.value })} maxLength={4000} /></label>
          )}
          {b.type === 'image' && (
            <div className="form">
              <label>Upload image<input type="file" accept="image/*" onChange={(e) => uploadImage(i, e.target.files?.[0])} /></label>
              <label>Or image address<input value={b.url || ''} onChange={(e) => patch(i, { url: e.target.value })} placeholder="https://..." /></label>
              <label>Alt text<input value={b.alt || ''} onChange={(e) => patch(i, { alt: e.target.value })} maxLength={160} /></label>
              {b.url && <img src={b.url} alt={b.alt || ''} style={{ maxWidth: 240, borderRadius: 10 }} />}
            </div>
          )}
          {b.type === 'video' && (
            <label>YouTube link
              <input value={b.url || ''} onChange={(e) => patch(i, { url: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." />
              {b.url && !youtubeId(b.url) && <span className="notice">This is not a valid YouTube link.</span>}
            </label>
          )}
          {b.type === 'button' && (
            <div className="form">
              <label>Label<input value={b.label || ''} onChange={(e) => patch(i, { label: e.target.value })} maxLength={60} /></label>
              <label>Link (start with / for pages on this site)<input value={b.href || ''} onChange={(e) => patch(i, { href: e.target.value })} /></label>
            </div>
          )}
          {b.type === 'spacer' && (
            <label>Height (px)<input type="number" min="8" max="300" value={b.height || 40} onChange={(e) => patch(i, { height: Number(e.target.value) })} /></label>
          )}
        </div>
      ))}

      <div className="form-actions">
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save and publish'}</button>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
