import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HOMEPAGE_DEFAULTS, loadHomepage } from '../lib/homepage.js';
import { loadPageBlocks } from '../lib/pageBlocks.js';
import SiteBackground from '../components/site/SiteBackground.jsx';
import BlockRenderer from '../components/site/BlockRenderer.jsx';
import Reveal from '../components/site/Reveal.jsx';
import Tilt from '../components/site/Tilt.jsx';
import { Video, ClipboardList, Award } from '../components/icons.js';

// Public homepage: animated 3D hero. Text comes from the CMS (settings "homepage"); extra blocks from "page_blocks".
export default function Home() {
  const [c, setC] = useState(HOMEPAGE_DEFAULTS);
  const [blocks, setBlocks] = useState([]);

  useEffect(() => {
    loadHomepage().then(setC);
    loadPageBlocks().then((p) => setBlocks(p.home));
  }, []);

  return (
    <div className="site-page">
      <SiteBackground />

      <section className="hero-3d">
        <div className="container hero-3d-inner">
          <Reveal>
            <span className="pill live hero-badge">{c.badge}</span>
          </Reveal>
          <Reveal delay={120}>
            <h1 className="hero-title">
              <span className="gradient-text">{c.title}</span>
            </h1>
          </Reveal>
          <Reveal delay={240}>
            <p className="lead">{c.lead}</p>
          </Reveal>
          <Reveal delay={360} className="hero-actions">
            <Link className="btn btn-gold btn-glow" to="/admission">{c.primaryText}</Link>
            <Link className="btn btn-glass" to="/gallery">See our gallery</Link>
          </Reveal>

          <div className="hero-stats">
            {c.stats.map((s, i) => (
              <Reveal key={i} delay={480 + i * 100}>
                <div><b>{s.value}</b><span>{s.label}</span></div>
              </Reveal>
            ))}
          </div>
        </div>

        <div className="float-stage" aria-hidden="true">
          <Tilt className="float-card fc1" strength={14}>
            <Video size={28} />
            <h3>Live classes</h3>
            <p>Voice, video, whiteboard and screen sharing.</p>
          </Tilt>
          <Tilt className="float-card fc2" strength={14}>
            <ClipboardList size={28} />
            <h3>Timed tests</h3>
            <p>Quizzes with instant results for students.</p>
          </Tilt>
          <Tilt className="float-card fc3" strength={14}>
            <Award size={28} />
            <h3>Certificates</h3>
            <p>Verifiable certificates after course completion.</p>
          </Tilt>
        </div>
      </section>

      <section className="container section">
        <Reveal className="section-head">
          <h2 className="gradient-text">How it works</h2>
          <p>Three simple steps to start learning with us.</p>
        </Reveal>
        <div className="grid-3">
          {c.steps.map((s, i) => (
            <Reveal key={i} delay={i * 120}>
              <Tilt className="card tilt3d-card">
                <span className="step-no">{String(i + 1).padStart(2, '0')}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </section>

      {blocks.length > 0 && (
        <section className="container section">
          <BlockRenderer blocks={blocks} />
        </section>
      )}
    </div>
  );
}
