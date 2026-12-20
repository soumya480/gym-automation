import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, Empty, Field, Modal, PageHeader, Table, fmtDate, money, useToast } from '../components/ui';

const loadRazorpay = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error('Could not load the payment gateway'));
    document.body.appendChild(s);
  });

export default function Memberships() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';
  const isMember = user.role === 'member';
  const [params, setParams] = useSearchParams();

  const [rows, setRows] = useState(null);
  const [plans, setPlans] = useState([]);
  const [members, setMembers] = useState([]);
  const [status, setStatus] = useState('');
  const [expiring, setExpiring] = useState(false);
  const [assign, setAssign] = useState(null);
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/memberships', {
        params: { status: status || undefined, expiringInDays: expiring ? 7 : undefined },
      });
      setRows(data);
    } catch (e) {
      toast(errMsg(e), 'error');
      setRows([]);
    }
  }, [status, expiring, toast]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api.get('/plans').then((r) => setPlans(r.data)).catch(() => {});
    if (isAdmin) api.get('/users', { params: { role: 'member', status: 'active' } }).then((r) => setMembers(r.data)).catch(() => {});
    if (isMember) api.get('/payments/online/config').then((r) => setOnline(r.data.enabled)).catch(() => {});
  }, [isAdmin, isMember]);

  // /memberships?assign=<memberId> opens the assign dialog pre-filled (used from the member profile)
  useEffect(() => {
    const m = params.get('assign');
    if (m && isAdmin && plans.length) {
      setAssign({ member: m, plan: plans[0]._id, startDate: '', discount: 0, paidAmount: '', method: 'cash', note: '' });
      setParams({}, { replace: true });
    }
  }, [params, isAdmin, plans, setParams]);

  const act = async (path, okMsg, confirmMsg) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    try {
      await api.post(path);
      toast(okMsg);
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const submitAssign = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/memberships', {
        ...assign,
        startDate: assign.startDate || undefined,
        discount: Number(assign.discount) || 0,
        paidAmount: Number(assign.paidAmount) || 0,
      });
      toast('Membership assigned');
      setAssign(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Opens Razorpay checkout for a plan ({plan}) or for the outstanding due on a membership ({membership}).
  const pay = async (body) => {
    setBusy(true);
    try {
      const { data: o } = await api.post('/payments/razorpay/order', body);
      await loadRazorpay();
      const rz = new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: 'GymHub', description: o.planName,
        prefill: o.prefill, theme: { color: '#e5452b' },
        handler: async (resp) => {
          try {
            await api.post('/payments/razorpay/verify', resp);
            toast(body.plan ? 'Payment successful! Membership activated.' : 'Payment successful! Thank you.');
            load();
          } catch (err) {
            toast(`${errMsg(err)} If money was deducted it will be confirmed automatically within a few minutes.`, 'error');
          }
        },
        modal: {
          ondismiss: () => api.post('/payments/razorpay/cancel', { razorpay_order_id: o.orderId }).catch(() => {}),
        },
      });
      rz.on('payment.failed', () => toast('Payment failed. You can try again from the same window.', 'error'));
      rz.open();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const buy = (plan) => pay({ plan: plan._id });

  const columns = [
    ...(!isMember ? [{ label: 'Member', render: (m) => <Link to={`/members/${m.member?._id}`}><b>{m.member?.name}</b></Link> }] : []),
    { label: 'Plan', render: (m) => m.plan?.name },
    { label: 'Period', render: (m) => `${fmtDate(m.startDate)} → ${fmtDate(m.endDate)}` },
    { label: 'Status', render: (m) => <Badge>{m.status}</Badge> },
    { label: 'Days left', render: (m) => (['active', 'frozen'].includes(m.status) ? m.daysLeft : '—') },
    { label: 'Amount', render: (m) => money(m.amount) },
    { label: 'Due', render: (m) => (m.dueAmount ? <b style={{ color: 'var(--red)' }}>{money(m.dueAmount)}</b> : '—') },
    ...(isMember && online
      ? [{
          label: '',
          render: (m) => (m.dueAmount > 0 ? <button className="btn sm primary" disabled={busy} onClick={() => pay({ membership: m._id })}>Pay {money(m.dueAmount)}</button> : null),
        }]
      : []),
    ...(isAdmin
      ? [{
          label: '',
          render: (m) => (
            <div className="row-actions">
              {['active', 'expired'].includes(m.status) && <button className="btn sm" onClick={() => act(`/memberships/${m._id}/renew`, 'Renewed', `Renew ${m.member?.name}'s ${m.plan?.name} plan?`)}>Renew</button>}
              {m.status === 'active' && <button className="btn sm" onClick={() => act(`/memberships/${m._id}/freeze`, 'Frozen')}>Freeze</button>}
              {m.status === 'frozen' && <button className="btn sm" onClick={() => act(`/memberships/${m._id}/unfreeze`, 'Unfrozen — end date extended')}>Unfreeze</button>}
              {['active', 'upcoming', 'frozen'].includes(m.status) && <button className="btn sm danger" onClick={() => act(`/memberships/${m._id}/cancel`, 'Cancelled', 'Cancel this membership?')}>Cancel</button>}
            </div>
          ),
        }]
      : []),
  ];

  const set = (k) => (e) => setAssign({ ...assign, [k]: e.target.value });
  const selectedPlan = assign && plans.find((p) => p._id === assign.plan);

  return (
    <>
      <PageHeader title={isMember ? 'My membership' : 'Memberships'} subtitle={isMember ? 'Your plans and renewals' : 'Assign, renew, freeze or cancel memberships'}>
        {!isMember && (
          <>
            <select className="input" style={{ width: 140 }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All status</option>
              {['active', 'upcoming', 'frozen', 'expired', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <label className="flex"><input type="checkbox" checked={expiring} onChange={(e) => setExpiring(e.target.checked)} /> Expiring in 7 days</label>
          </>
        )}
        {isAdmin && (
          <button className="btn primary" disabled={!plans.length} onClick={() => setAssign({ member: '', plan: plans[0]?._id || '', startDate: '', discount: 0, paidAmount: '', method: 'cash', note: '' })}>
            + Assign membership
          </button>
        )}
      </PageHeader>

      <div className="card"><Table columns={columns} rows={rows} empty="No memberships found." /></div>

      {isMember && (
        <div className="section">
          <h2>Buy or renew a plan</h2>
          {!online && <p className="muted">Online payments are not enabled yet. Please pay at the front desk and the staff will activate your plan.</p>}
          <div className="grid three">
            {plans.length === 0 && <Empty>No plans available.</Empty>}
            {plans.map((p) => (
              <div className="plan-card card" key={p._id}>
                <b>{p.name}</b>
                <span className="price">{money(p.price)}</span>
                <span className="muted">{p.durationDays} days</span>
                <ul>{p.features?.map((f) => <li key={f}>{f}</li>)}</ul>
                {online && <button className="btn primary" disabled={busy} onClick={() => buy(p)}>Pay online</button>}
              </div>
            ))}
          </div>
        </div>
      )}

      {assign && (
        <Modal title="Assign membership" onClose={() => setAssign(null)}>
          <form className="form-grid" onSubmit={submitAssign}>
            <Field label="Member *" full>
              <select className="input" value={assign.member} onChange={set('member')} required>
                <option value="">Select member…</option>
                {members.map((m) => <option key={m._id} value={m._id}>{m.name} ({m.memberCode})</option>)}
              </select>
            </Field>
            <Field label="Plan *">
              <select className="input" value={assign.plan} onChange={set('plan')} required>
                {plans.filter((p) => p.isActive).map((p) => <option key={p._id} value={p._id}>{p.name} — {money(p.price)}</option>)}
              </select>
            </Field>
            <Field label="Start date (blank = now / after current)"><input className="input" type="date" value={assign.startDate} onChange={set('startDate')} /></Field>
            <Field label="Discount (₹)"><input className="input" type="number" min="0" value={assign.discount} onChange={set('discount')} /></Field>
            <Field label="Paid now (₹)"><input className="input" type="number" min="0" value={assign.paidAmount} onChange={set('paidAmount')} /></Field>
            <Field label="Payment method">
              <select className="input" value={assign.method} onChange={set('method')}>
                {['cash', 'upi', 'card', 'bank'].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Note"><input className="input" value={assign.note} onChange={set('note')} /></Field>
            {selectedPlan && (
              <div className="full muted">Payable: <b>{money(Math.max(0, selectedPlan.price - (Number(assign.discount) || 0)))}</b></div>
            )}
            <div className="form-actions full">
              <button type="button" className="btn" onClick={() => setAssign(null)}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Assign'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
