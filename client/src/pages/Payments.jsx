import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, Field, Modal, PageHeader, StatCard, Table, fmtDate, money, useToast } from '../components/ui';

export default function Payments() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';

  const [rows, setRows] = useState(null);
  const [filters, setFilters] = useState({ from: '', to: '', method: '', status: '' });
  const [members, setMembers] = useState([]);
  const [dues, setDues] = useState([]);
  const [adding, setAdding] = useState(null);

  const params = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), [filters]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/payments', { params });
      setRows(data);
    } catch (e) {
      toast(errMsg(e), 'error');
      setRows([]);
    }
  }, [params, toast]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (isAdmin) api.get('/users', { params: { role: 'member' } }).then((r) => setMembers(r.data)).catch(() => {});
  }, [isAdmin]);

  // when a member is picked in the dialog, fetch their memberships that still have dues
  const pickMember = async (id) => {
    setAdding((a) => ({ ...a, member: id, membership: '' }));
    setDues([]);
    if (!id) return;
    try {
      const { data } = await api.get('/memberships', { params: { member: id } });
      setDues(data.filter((m) => m.dueAmount > 0 && m.status !== 'cancelled'));
    } catch { /* ignore */ }
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/payments', { ...adding, amount: Number(adding.amount), membership: adding.membership || undefined });
      toast('Payment recorded');
      setAdding(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const exportCsv = async () => {
    try {
      const { data } = await api.get('/payments/export', { params, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'payments.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const total = (rows || []).filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0);
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  const columns = [
    { label: 'Invoice', render: (p) => <span className="code">{p.invoiceNo}</span> },
    { label: 'Date', render: (p) => fmtDate(p.paidAt) },
    ...(isAdmin ? [{ label: 'Member', render: (p) => p.member?.name }] : []),
    { label: 'For', render: (p) => p.membership?.plan?.name || p.plan?.name || p.note || '—' },
    { label: 'Amount', render: (p) => <b>{money(p.amount)}</b> },
    { label: 'Method', key: 'method' },
    { label: 'Status', render: (p) => <Badge>{p.status}</Badge> },
    { label: '', render: (p) => (p.status === 'paid' ? <a className="btn sm" href={`/invoice/${p._id}`} target="_blank" rel="noreferrer">Invoice</a> : null) },
  ];

  return (
    <>
      <PageHeader title="Payments" subtitle={isAdmin ? 'Collect payments, view history and export' : 'Your payment history and invoices'}>
        {isAdmin && (
          <>
            <button className="btn" onClick={exportCsv}>Export CSV</button>
            <button className="btn primary" onClick={() => setAdding({ member: '', membership: '', amount: '', method: 'cash', note: '' })}>+ Record payment</button>
          </>
        )}
      </PageHeader>

      <div className="stats"><StatCard label="Total collected (filtered)" value={money(total)} tone="good" /></div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="flex">
          <Field label="From"><input className="input" type="date" value={filters.from} onChange={setF('from')} /></Field>
          <Field label="To"><input className="input" type="date" value={filters.to} onChange={setF('to')} /></Field>
          <Field label="Method">
            <select className="input" value={filters.method} onChange={setF('method')}>
              <option value="">All</option>{['cash', 'upi', 'card', 'bank', 'razorpay'].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={filters.status} onChange={setF('status')}>
              <option value="">All</option>{['paid', 'pending', 'failed'].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
        </div>
      </div>

      <div className="card"><Table columns={columns} rows={rows} empty="No payments found." /></div>

      {adding && (
        <Modal title="Record payment" onClose={() => setAdding(null)}>
          <form className="form-grid" onSubmit={submit}>
            <Field label="Member *" full>
              <select className="input" value={adding.member} onChange={(e) => pickMember(e.target.value)} required>
                <option value="">Select member…</option>
                {members.map((m) => <option key={m._id} value={m._id}>{m.name} ({m.memberCode})</option>)}
              </select>
            </Field>
            <Field label="Apply to membership (optional)" full>
              <select className="input" value={adding.membership} onChange={(e) => {
                const m = dues.find((d) => d._id === e.target.value);
                setAdding({ ...adding, membership: e.target.value, amount: m ? m.dueAmount : adding.amount });
              }}>
                <option value="">Standalone payment</option>
                {dues.map((m) => <option key={m._id} value={m._id}>{m.plan?.name} — due {money(m.dueAmount)}</option>)}
              </select>
            </Field>
            <Field label="Amount (₹) *"><input className="input" type="number" min="1" value={adding.amount} onChange={(e) => setAdding({ ...adding, amount: e.target.value })} required /></Field>
            <Field label="Method">
              <select className="input" value={adding.method} onChange={(e) => setAdding({ ...adding, method: e.target.value })}>
                {['cash', 'upi', 'card', 'bank'].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Note" full><input className="input" value={adding.note} onChange={(e) => setAdding({ ...adding, note: e.target.value })} /></Field>
            <div className="form-actions full">
              <button type="button" className="btn" onClick={() => setAdding(null)}>Cancel</button>
              <button className="btn primary">Save payment</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
