import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { openFile } from '../../lib/storage.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Payments: students submit a receipt; staff approve (which enrolls the student automatically) or reject.
// Super Admin can refund. Coupons are created here and checked by the server when a student pays.
export default function PaymentsSection() {
  const { role } = useAuth();
  const isSuper = role === 'super_admin';
  const [filter, setFilter] = useState('pending');
  const [payments, setPayments] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [coupon, setCoupon] = useState({ code: '', percent_off: 10, expires_at: '', max_uses: '' });
  const [notice, setNotice] = useState('');

  async function load() {
    let q = supabase
      .from('payments')
      .select('id, amount, currency, method, reference, receipt_url, coupon_code, status, note, created_at, profiles!payments_user_id_fkey(full_name), courses(title)')
      .order('created_at', { ascending: false });
    if (filter !== 'all') q = q.eq('status', filter);
    const { data, error } = await q;
    if (error) setNotice(error.message);
    else setPayments(data ?? []);

    const { data: c } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
    setCoupons(c ?? []);
  }

  useEffect(() => { load(); }, [filter]);

  async function run(fn, success) {
    const { error } = await fn();
    setNotice(error ? error.message : success);
    load();
  }

  const approve = (p) => run(() => supabase.rpc('approve_payment', { p_id: p.id }), 'Payment approved. Student is enrolled.');

  function reject(p) {
    const note = window.prompt('Reason for rejecting (shown to the student):', 'Receipt not matched.');
    if (note === null) return;
    run(() => supabase.rpc('reject_payment', { p_id: p.id, p_note: note }), 'Payment rejected.');
  }

  function refund(p) {
    if (!window.confirm('Refund this payment? The student will lose access to the course.')) return;
    run(() => supabase.rpc('refund_payment', { p_id: p.id }), 'Payment refunded.');
  }

  async function createCoupon(e) {
    e.preventDefault();
    const { error } = await supabase.from('coupons').insert({
      code: coupon.code.trim().toUpperCase(),
      percent_off: Number(coupon.percent_off),
      expires_at: coupon.expires_at || null,
      max_uses: coupon.max_uses ? Number(coupon.max_uses) : null,
    });
    if (!error) setCoupon({ code: '', percent_off: 10, expires_at: '', max_uses: '' });
    setNotice(error ? error.message : 'Coupon created.');
    load();
  }

  const toggleCoupon = (c) => run(() => supabase.from('coupons').update({ active: !c.active }).eq('id', c.id), 'Coupon updated.');

  return (
    <div className="section-stack">
      <div className="toolbar">
        {['pending', 'approved', 'rejected', 'refunded', 'all'].map((s) => (
          <button key={s} className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setFilter(s)}>
            {s}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Student</th><th>Course</th><th>Amount</th><th>Method / ref</th><th>Coupon</th><th>Status</th><th>Receipt</th><th></th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{p.profiles?.full_name || 'Student'}</td>
                <td>{p.courses?.title}</td>
                <td>{p.currency} {Number(p.amount).toLocaleString()}</td>
                <td>{p.method}{p.reference ? ` · ${p.reference}` : ''}</td>
                <td>{p.coupon_code || '—'}</td>
                <td><span className={`pill ${p.status === 'approved' ? 'ok' : p.status === 'pending' ? '' : 'warn'}`}>{p.status}</span></td>
                <td>
                  {p.receipt_url
                    ? <button className="btn btn-ghost btn-sm" onClick={() => openFile('submissions', p.receipt_url)}>Open receipt</button>
                    : '—'}
                </td>
                <td className="row-actions">
                  {p.status === 'pending' && <>
                    <button className="btn btn-primary btn-sm" onClick={() => approve(p)}>Approve</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => reject(p)}>Reject</button>
                  </>}
                  {p.status === 'approved' && isSuper && (
                    <button className="btn btn-ghost btn-sm" onClick={() => refund(p)}>Refund</button>
                  )}
                </td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan={8} className="muted">No payments here.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card form-card form">
        <h3>Coupons</h3>
        <form onSubmit={createCoupon} className="form-grid">
          <label>Code<input required value={coupon.code} onChange={(e) => setCoupon({ ...coupon, code: e.target.value })} placeholder="SPRING25" /></label>
          <label>Percent off<input type="number" min="1" max="100" required value={coupon.percent_off} onChange={(e) => setCoupon({ ...coupon, percent_off: e.target.value })} /></label>
          <label>Expires on<input type="date" value={coupon.expires_at} onChange={(e) => setCoupon({ ...coupon, expires_at: e.target.value })} /></label>
          <label>Max uses (blank = unlimited)<input type="number" min="1" value={coupon.max_uses} onChange={(e) => setCoupon({ ...coupon, max_uses: e.target.value })} /></label>
          <button className="btn btn-primary">Add coupon</button>
        </form>
        <table className="table">
          <thead><tr><th>Code</th><th>Off</th><th>Used</th><th>Expires</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.id}>
                <td>{c.code}</td><td>{c.percent_off}%</td>
                <td>{c.used_count}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : 'Never'}</td>
                <td>{c.active ? 'Active' : 'Off'}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => toggleCoupon(c)}>{c.active ? 'Turn off' : 'Turn on'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
