import { Link } from 'react-router-dom';
import Reveal from './Reveal.jsx';
import Tilt from './Tilt.jsx';
import { youtubeId } from '../../lib/pageBlocks.js';

// Renders the blocks a page was built from in the admin "Website Pages" editor.
export default function BlockRenderer({ blocks = [] }) {
  return (
    <div className="block-stack">
      {blocks.map((b, i) => (
        <Reveal key={b.id || i} delay={Math.min(i * 90, 450)} className="block">
          <Block b={b} />
        </Reveal>
      ))}
    </div>
  );
}

function Block({ b }) {
  switch (b.type) {
    case 'heading': {
      const Tag = `h${Math.min(Math.max(b.level || 2, 1), 4)}`;
      return <Tag className="block-heading gradient-text">{b.text}</Tag>;
    }
    case 'text':
      return <p className="block-text">{b.text}</p>;
    case 'image':
      return b.url ? (
        <Tilt className="block-image-wrap" strength={6}>
          <img className="block-image" src={b.url} alt={b.alt || ''} loading="lazy" />
        </Tilt>
      ) : null;
    case 'video': {
      const id = youtubeId(b.url);
      return id ? (
        <div className="block-video">
          <iframe src={`https://www.youtube.com/embed/${id}`} title="YouTube video" loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
      ) : null;
    }
    case 'button':
      return b.href?.startsWith('/') ? (
        <Link className="btn btn-gold site-btn" to={b.href}>{b.label}</Link>
      ) : (
        <a className="btn btn-gold site-btn" href={b.href} target="_blank" rel="noopener noreferrer">{b.label}</a>
      );
    case 'spacer':
      return <div style={{ height: Number(b.height) || 40 }} />;
    default:
      return null;
  }
}
