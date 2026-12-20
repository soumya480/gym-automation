import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, Field, PageHeader, StatCard, Table, fmtDate, fmtTime, useToast } from '../components/ui';

const durationOf = (a) => {
  if (!a.checkOut) return '—';
  const mins = Math.round((new Date(a.checkOut) - new Date(a.checkIn)) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

function StaffDesk() {
  const toast = useToast();
  const inputRef = useRef(null);
  const [code, setCode] = useState('');
  const [today, setToday] = useState(null);
  const [last, setLast] = useState(null);

  const loadToday = useCallback(() => {
    api.get('/attendance/today').then((r) => setToday(r.data)).catch((e) => toast(errMsg(e), 'error'));
  }, [toast]);
  useEffect(loadToday, [loadToday]);

  const run = async (kind) => {
    const memberCode = code.trim();
    if (!memberCode) return;
    try {
      const { data } = await api.post(`/attendance/${kind}`, { memberCode, method: 'qr' });
      setLast({ ok: true, text: `${data.member?.name} ${kind === 'check-in' ? 'checked in' : 'checked out'} at ${fmtTime(kind === 'check-in' ? data.checkIn : data.checkOut)}` });
      loadToday();
    } catch (e) {
      setLast({ ok: false, text: errMsg(e) });
    } finally {
      setCode('');
      inputRef.current?.focus();
    }
  };

  const checkOutRow = async (a) => {
    try {
      await api.post('/attendance/check-out', { memberCode: a.member.memberCode });
      loadToday();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <>
      <div className="stats">
        <StatCard label="Check-ins today" value={today?.total ?? '…'} />
        <StatCard label="Inside right now" value={today?.inside ?? '…'} tone="good" />
      </div>

      <div className="card">
        <h2>Front desk</h2>
        <p className="muted">Scan the member's QR with a barcode/QR scanner (it types the code), or type the member code and press Enter.</p>
        <div className="flex" style={{ marginTop: 10 }}>
          <input
            ref={inputRef}
            autoFocus
            className="input big-input"
            style={{ maxWidth: 320 }}
            placeholder="Member code e.g. GYM123456"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && run('check-in')}
          />
          <button className="btn primary" onClick={() => run('check-in')}>Check in</button>
          <button className="btn" onClick={() => run('check-out')}>Check out</button>
        </div>
        {last && <p style={{ marginTop: 10, color: last.ok ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>{last.text}</p>}
      </div>

      <div className="card">
        <h2>Today</h2>
        <Table rows={today?.records} empty="No check-ins yet today." columns={[
          { label: 'Member', render: (a) => <b>{a.member?.name}</b> },
          { label: 'Code', render: (a) => <span className="code">{a.member?.memberCode}</span> },
          { label: 'In', render: (a) => fmtTime(a.checkIn) },
          { label: 'Out', render: (a) => (a.checkOut ? fmtTime(a.checkOut) : '—') },
          { label: 'Status', render: (a) => <Badge tone={a.checkOut ? 'gray' : 'green'}>{a.checkOut ? 'left' : 'inside'}</Badge> },
          { label: '', render: (a) => (!a.checkOut ? <button className="btn sm" onClick={() => checkOutRow(a)}>Check out</button> : null) },
        ]} />
      </div>
    </>
  );
}

export default function Attendance() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [from, setFrom] = useState(() => new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    api.get('/attendance', { params: { from, to } }).then((r) => setRows(r.data)).catch((e) => { toast(errMsg(e), 'error'); setRows([]); });
  }, [from, to, toast]);

  const isStaff = user.role !== 'member';

  return (
    <>
      <PageHeader title="Attendance" subtitle={isStaff ? 'Check members in and out, review history' : 'Your gym visits'} />
      {isStaff && <StaffDesk />}
      <div className="card section">
        <div className="flex" style={{ justifyContent: 'space-between' }}>
          <h2>History</h2>
          <div className="flex">
            <Field label="From"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        </div>
        <Table rows={rows} empty="No visits in this period." columns={[
          { label: 'Date', render: (a) => fmtDate(a.checkIn) },
          ...(isStaff ? [{ label: 'Member', render: (a) => a.member?.name }] : []),
          { label: 'In', render: (a) => fmtTime(a.checkIn) },
          { label: 'Out', render: (a) => (a.checkOut ? fmtTime(a.checkOut) : '—') },
          { label: 'Duration', render: durationOf },
          { label: 'Via', key: 'method' },
        ]} />
        {rows && <p className="muted" style={{ marginTop: 8 }}>{rows.length} visit(s)</p>}
      </div>
    </>
  );
}
