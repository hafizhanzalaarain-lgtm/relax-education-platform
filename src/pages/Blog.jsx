import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Public blog: list of published posts, and one post by its slug.
export default function Blog() {
  const { slug } = useParams();
  return slug ? <Post slug={slug} /> : <List />;
}

function List() {
  const [posts, setPosts] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('blog_posts').select('slug, title, excerpt, published_at')
      .eq('published', true).order('published_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) return setNotice(error.message);
        setPosts(data ?? []);
      });
  }, []);

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">Blog and news</span>
        <h2>From the academy</h2>
      </div>
      {notice && <p className="notice">{notice}</p>}
      {!posts && <p>Loading...</p>}
      <div className="grid-2">
        {(posts ?? []).map((p) => (
          <Link key={p.slug} to={`/blog/${p.slug}`} className="card form-card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <h3>{p.title}</h3>
            <p className="muted">{p.excerpt || ''}</p>
            <span className="muted small">{p.published_at ? new Date(p.published_at).toLocaleDateString() : ''}</span>
          </Link>
        ))}
        {posts && !posts.length && <p>No posts yet.</p>}
      </div>
    </section>
  );
}

function Post({ slug }) {
  const [post, setPost] = useState(undefined);

  useEffect(() => {
    supabase.from('blog_posts').select('title, body, published_at').eq('slug', slug).eq('published', true).maybeSingle()
      .then(({ data }) => setPost(data ?? null));
  }, [slug]);

  if (post === undefined) return <p className="container section">Loading...</p>;
  if (post === null) return <p className="container section">This post was not found. <Link to="/blog">Back to blog</Link></p>;

  return (
    <article className="container narrow section">
      <Link to="/blog" className="muted small">← Back to blog</Link>
      <h1 style={{ marginTop: 12 }}>{post.title}</h1>
      <p className="muted small">{post.published_at ? new Date(post.published_at).toLocaleDateString() : ''}</p>
      {/* Plain text: paragraphs are kept, HTML is never rendered. */}
      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{post.body}</div>
    </article>
  );
}
