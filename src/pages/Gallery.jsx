import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { youtubeId } from '../lib/pageBlocks.js';
import SiteBackground from '../components/site/SiteBackground.jsx';
import Reveal from '../components/site/Reveal.jsx';
import Tilt from '../components/site/Tilt.jsx';

// Public gallery: photos, uploaded videos, and YouTube videos added by the admin.
export default function Gallery() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('gallery_items').select('id, kind, title, storage_path, url, position')
      .eq('published', true).order('position').order('created_at', { ascending: false })
      .then(({ data, error: e }) => { if (e) setError(e.message); else setItems(data ?? []); });
  }, []);

  function publicUrl(path) {
    return supabase.storage.from('gallery').getPublicUrl(path).data.publicUrl;
  }

  return (
    <div className="site-page">
      <SiteBackground />
      <section className="container section site-page-body">
        <Reveal className="section-head">
          <h2 className="gradient-text">Gallery</h2>
          <p>Moments from our classes, events and students.</p>
        </Reveal>
        {error && <p className="notice">{error}</p>}
        {!items && !error && <p className="muted">Loading gallery…</p>}
        {items && items.length === 0 && <p className="muted">No photos or videos yet.</p>}
        <div className="gallery-grid">
          {(items ?? []).map((it, i) => (
            <Reveal key={it.id} delay={Math.min(i * 70, 500)}>
              <Tilt className="gallery-card" strength={8}>
                {it.kind === 'image' && <img src={publicUrl(it.storage_path)} alt={it.title || 'Gallery photo'} loading="lazy" />}
                {it.kind === 'video_file' && <video src={publicUrl(it.storage_path)} controls preload="metadata" />}
                {it.kind === 'youtube' && (youtubeId(it.url)
                  ? <iframe src={`https://www.youtube.com/embed/${youtubeId(it.url)}`} title={it.title || 'YouTube video'} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
                  : <div className="muted small">Invalid YouTube link</div>)}
                {it.title && <div className="gallery-title">{it.title}</div>}
              </Tilt>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
