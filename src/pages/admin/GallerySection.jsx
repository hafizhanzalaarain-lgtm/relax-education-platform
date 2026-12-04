import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { uploadFile, kindFromFile } from '../../lib/storage.js';
import { youtubeId } from '../../lib/pageBlocks.js';

// Gallery manager: upload photos and videos, or add YouTube links. Toggle visibility on the public Gallery page.
export default function GallerySection() {
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await supabase.from('gallery_items').select('*').order('position').order('created_at', { ascending: false });
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function upload(e) {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      for (const file of files) {
        if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name} is larger than 50 MB.`);
        const path = await uploadFile('gallery', 'items', file);
        const kind = kindFromFile(file) === 'video' ? 'video_file' : 'image';
        const { data: auth } = await supabase.auth.getUser();
        const { error } = await supabase.from('gallery_items').insert({
          kind, title: title.trim(), storage_path: path, created_by: auth.user.id,
        });
        if (error) throw error;
      }
      setNotice(`${files.length} file(s) added.`);
      setTitle('');
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addYoutube(e) {
    e.preventDefault();
    if (!youtubeId(ytUrl)) return setNotice('Enter a valid YouTube link.');
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('gallery_items').insert({
      kind: 'youtube', title: title.trim(), url: ytUrl.trim(), created_by: auth.user.id,
    });
    setNotice(error ? error.message : 'YouTube video added.');
    if (!error) { setYtUrl(''); setTitle(''); load(); }
  }

  async function toggle(it) {
    const { error } = await supabase.from('gallery_items').update({ published: !it.published }).eq('id', it.id);
    setNotice(error ? error.message : (it.published ? 'Hidden from the public gallery.' : 'Shown on the public gallery.'));
    load();
  }

  async function remove(it) {
    if (!window.confirm('Delete this item?')) return;
    if (it.storage_path) await supabase.storage.from('gallery').remove([it.storage_path]);
    const { error } = await supabase.from('gallery_items').delete().eq('id', it.id);
    setNotice(error ? error.message : 'Deleted.');
    load();
  }

  function publicUrl(path) { return supabase.storage.from('gallery').getPublicUrl(path).data.publicUrl; }

  return (
    <section className="section-stack">
      <div className="card2 form">
        <h3>Add to the gallery</h3>
        <label>Title (optional)<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
        <label>Upload photos or videos (up to 50 MB each)
          <input type="file" multiple accept="image/*,video/mp4,video/webm" onChange={upload} disabled={busy} />
        </label>
        <form className="form" onSubmit={addYoutube}>
          <label>Or add a YouTube link<input value={ytUrl} onChange={(e) => setYtUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." /></label>
          <div className="form-actions"><button className="btn btn-primary" disabled={!ytUrl}>Add YouTube video</button></div>
        </form>
      </div>

      <div className="gallery-admin-grid">
        {items.map((it) => (
          <div key={it.id} className="card2 gallery-admin-card">
            {it.kind === 'image' && <img src={publicUrl(it.storage_path)} alt={it.title || ''} />}
            {it.kind === 'video_file' && <video src={publicUrl(it.storage_path)} controls preload="metadata" />}
            {it.kind === 'youtube' && <div className="muted small">YouTube: {youtubeId(it.url) || 'invalid link'}</div>}
            <div className="small">{it.title || (it.kind === 'youtube' ? 'YouTube video' : 'Untitled')}</div>
            <div className="row-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(it)}>{it.published ? 'Hide' : 'Show'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(it)}>Delete</button>
            </div>
          </div>
        ))}
        {!items.length && <p className="muted">Nothing in the gallery yet.</p>}
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
