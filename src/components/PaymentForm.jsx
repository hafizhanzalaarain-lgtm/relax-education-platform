import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { uploadFile } from '../lib/storage.js';

const METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'jazzcash', label: 'JazzCash' },
  { value: 'easypaisa', label: 'Easypaisa' },
  { value: 'other', label: 'Other' },
];

// Pay for a course: the student sends the reference and receipt, and an admin approves it.
// Free courses enroll straight away. The database checks the price and coupon, not this screen.
export default function PaymentForm({ courseId, price, onDone }) {
  const { session } = useAuth();
  const me = session?.user?.id;
  const isFree = !(Number(price) > 0);
  const [method, setMethod] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [coupon, setCoupon] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState([]);

  async function loadHistory() {
    if (!me) return;
    const { data } = await supabase.from('payments').select('id, amount, status, method, created_at, note')
      .eq('course_id', courseId).eq('user_id', me).order('created_at', { ascending: false });
    setHistory(data ?? []);
  }

  useEffect(() => { loadHistory(); }, [courseId, me]);

  async function submit(e) {
    e.preventDefault();
    if (!isFree && !file) return setNotice('Attach the payment receipt (screenshot or PDF).');
    setBusy(true);
    setNotice('');
    try {
      let receipt = null;
      if (file) {
        if (file.size > 10 * 1024 * 1024) throw new Error('Receipt is larger than 10 MB.');
        receipt = await uploadFile('submissions', `${me}/receipts`, file);
      }
      const { error } = await supabase.rpc('create_payment', {
        p_course_id: courseId,
        p_method: isFree ? 'free' : method,
        p_reference: reference.trim() || null,
        p_coupon: coupon.trim() || null,
        p_receipt: receipt,
      });
      if (error) throw error;
      setNotice(isFree ? 'You are enrolled. Welcome!' : 'Payment sent. It will be active after the admin approves the receipt.');
      setReference('');
      setCoupon('');
      setFile(null);
      loadHistory();
      if (isFree && onDone) onDone();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  const pending = history.some((h) => h.status === 'pending');

  return (
    <div className="card2 form">
      <h3>{isFree ? 'Free course' : `Pay PKR ${Number(price).toLocaleString()}`}</h3>
      {!isFree && (
        <form className="form" onSubmit={submit}>
          <label>Payment method
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
          <label>Transaction or reference number<input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} /></label>
          <label>Coupon code (optional)<input value={coupon} onChange={(e) => setCoupon(e.target.value)} maxLength={40} /></label>
          <label>Payment receipt (screenshot or PDF, up to 10 MB)<input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          <div className="form-actions"><button className="btn btn-primary" disabled={busy || pending}>{busy ? 'Sending…' : pending ? 'Waiting for approval' : 'Send payment'}</button></div>
        </form>
      )}
      {isFree && (
        <div className="form-actions"><button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Enrolling…' : 'Enroll now'}</button></div>
      )}
      {history.length > 0 && (
        <ul className="list small">
          {history.map((h) => (
            <li key={h.id}>{new Date(h.created_at).toLocaleDateString()} · {h.method} · <strong>{h.status}</strong>{h.note ? ` · ${h.note}` : ''}</li>
          ))}
        </ul>
      )}
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
