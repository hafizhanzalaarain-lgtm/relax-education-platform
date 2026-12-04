import { useEffect, useState } from 'react';
import { loadPageBlocks, DEFAULT_BLOCKS } from '../lib/pageBlocks.js';
import SiteBackground from '../components/site/SiteBackground.jsx';
import BlockRenderer from '../components/site/BlockRenderer.jsx';

// About page: content blocks edited in the admin "Website Pages" section.
export default function About() {
  const [blocks, setBlocks] = useState(DEFAULT_BLOCKS.about);
  useEffect(() => { loadPageBlocks().then((p) => setBlocks(p.about.length ? p.about : DEFAULT_BLOCKS.about)); }, []);
  return (
    <div className="site-page">
      <SiteBackground />
      <section className="container section site-page-body">
        <BlockRenderer blocks={blocks} />
      </section>
    </div>
  );
}
