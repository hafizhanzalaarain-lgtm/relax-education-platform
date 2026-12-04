import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

const toSlug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const blank = { id: null, title: '', slug: '', excerpt: '', body: '', published: false };

// Write and publish blog posts. Published posts appear on the public /blog page.
export default function BlogSection() {
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState(blank);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('blog_posts').select('id, title, slug, excerpt, body, published, published_at')
      .order('created_at', { ascending: false });
    if (error) return setNotice(error.message);
    setPosts(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const slug = form.slug || toSlug(form.title);
    const row = {
      title: form.title.trim(),
      slug,
      excerpt: form.excerpt.trim() || null,
      body: form.body,
      published: form.published,
      published_at: form.published ? new Date().toISOString() : null,
      author_id: auth.user.id,
    };
    const { error } = form.id
      ? await supabase.from('blog_posts').update(row).eq('id', form.id)
      : await supabase.from('blog_posts').insert(row);
    setNotice(error ? error.message : (form.published ? 'Post published.' : 'Draft saved.'));
    if (!error) setForm(blank);
    load();
  }

  async function remove(p) {
    if (!window.confirm(`Delete "${p.title}"?`)) return;
    const { error } = await supabase.from('blog_posts').delete().eq('id', p.id);
    setNotice(error ? error.message : 'Post deleted.');
    load();
  }

  return (
    <div className="section-stack">
      <form className="card form-card form" onSubmit={save}>
        <h3>{form.id ? 'Edit post' : 'New post'}</h3>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
        <label>Web address (slug, lowercase letters, numbers and dashes)
          <input value={form.slug} placeholder={toSlug(form.title) || 'auto from title'} onChange={(e) => setForm({ ...form, slug: toSlug(e.target.value) })} />
        </label>
        <label>Short summary<input value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} /></label>
        <label>Body (plain text; blank lines start new paragraphs)<textarea rows={10} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></label>
        <label className="option"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Publish now</label>
        <div className="form-actions">
          {form.id && <button type="button" className="btn btn-ghost" onClick={() => setForm(blank)}>Cancel</button>}
          <button className="btn btn-primary">{form.id ? 'Save changes' : 'Save post'}</button>
        </div>
      </form>

      <div className="card form-card">
        <h3>All posts</h3>
        <table className="table">
          <thead><tr><th>Title</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td>{p.title} <span className="muted small">/blog/{p.slug}</span></td>
                <td><span className={`pill ${p.published ? 'ok' : ''}`}>{p.published ? 'Published' : 'Draft'}</span></td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setForm({ id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt || '', body: p.body || '', published: p.published })}>Edit</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(p)}>Delete</button>
                </td>
              </tr>
            ))}
            {!posts.length && <tr><td colSpan={3}>No posts yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
