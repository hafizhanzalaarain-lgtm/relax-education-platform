import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { loadPageBlocks, DEFAULT_BLOCKS } from '../lib/pageBlocks.js';
import SiteBackground from '../components/site/SiteBackground.jsx';
import BlockRenderer from '../components/site/BlockRenderer.jsx';
import Reveal from '../components/site/Reveal.jsx';
import Tilt from '../components/site/Tilt.jsx';

const EMPTY = { name: '', email: '', phone: '', message: '' };

// Contact page: content blocks from the CMS plus an enquiry form. Enquiries appear in the admin "Enquiries" section.
export default function Contact() {
  const [blocks, setBlocks] = useState(DEFAULT_BLOCKS.contact);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { loadPageBlocks().then((p) => setBlocks(p.contact.length ? p.contact : DEFAULT_BLOCKS.contact)); }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from('contact_messages').insert({
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      message: form.message.trim(),
    });
    setBusy(false);
    if (error) return setStatus({ type: 'error', text: 'Could not send. Please check the fields and try again.' });
    setForm(EMPTY);
    setStatus({ type: 'ok', text: 'Thank you. We received your message.' });
  }

  return (
    <div className="site-page">
      <SiteBackground />
      <section className="container section site-page-body">
        <BlockRenderer blocks={blocks} />
        <Reveal delay={200}>
          <Tilt className="contact-card" strength={5}>
            <form className="form contact-form" onSubmit={submit}>
              <h3 className="gradient-text">Send us an enquiry</h3>
              <label>Full name<input required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label>Email<input type="email" maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label>Phone<input maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label>Message<textarea rows={5} required minLength={5} maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
              <div className="form-actions"><button className="btn btn-primary btn-glow" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button></div>
              {status.text && <p className={status.type === 'ok' ? 'notice ok' : 'notice'}>{status.text}</p>}
            </form>
          </Tilt>
        </Reveal>
      </section>
    </div>
  );
}
