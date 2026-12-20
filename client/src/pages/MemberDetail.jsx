import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, PageHeader, Spinner, Table, fmtDate, fmtDateTime, fmtTime, money, useToast } from '../components/ui';
import { ProgressChart } from './Progress';

export default function MemberDetail() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('memberships');
  const [progress, setProgress] = useState([]);

  useEffect(() => {
    api.get(`/users/${id}/overview`).then((r) => setD(r.data)).catch((e) => toast(errMsg(e), 'error'));
    api.get('/progress', { params: { member: id } }).then((r) => setProgress(r.data)).catch(() => {});
  }, [id, toast]);

  if (!d) return <Spinner />;
  const u = d.user;

  return (
    <>
      <PageHeader title={u.name} subtitle={`${u.email}${u.phone ? ` · ${u.phone}` : ''}`}>
        <Link className="btn" to="/members">← Back</Link>
        {me.role === 'admin' && <Link className="btn primary" to={`/memberships?assign=${u._id}`}>Assign membership</Link>}
        <Link className="btn" to={`/workouts?member=${u._id}`}>Workout plans</Link>
        <Link className="btn" to={`/diets?member=${u._id}`}>Diet plans</Link>
      </PageHeader>

      <div className="grid two">
        <div className="card">
          <h2>Profile</h2>
          <div className="list-row"><span className="muted">Status</span><Badge>{u.status}</Badge></div>
          <div className="list-row"><span className="muted">Gender / DOB</span><span>{u.gender || '—'} · {fmtDate(u.dob)}</span></div>
          <div className="list-row"><span className="muted">Joined</span><span>{fmtDate(u.joinDate)}</span></div>
          <div className="list-row"><span className="muted">Trainer</span><span>{u.trainer?.name || '—'}</span></div>
          <div className="list-row"><span className="muted">Emergency contact</span><span>{u.emergencyContact?.name ? `${u.emergencyContact.name} (${u.emergencyContact.phone || '—'})` : '—'}</span></div>
          <div className="list-row"><span className="muted">Health notes</span><span style={{ maxWidth: 260, textAlign: 'right' }}>{u.healthNotes || '—'}</span></div>
        </div>
        <div className="card">
          <h2>Member card</h2>
          <div className="qr-box"><QRCodeSVG value={u.memberCode || 'N/A'} size={140} /><span className="code">{u.memberCode}</span></div>
        </div>
      </div>

      <div className="card section">
        <div className="tabs">
          {['memberships', 'payments', 'attendance', 'progress'].map((t) => (
            <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)} style={{ textTransform: 'capitalize' }}>{t}</button>
          ))}
        </div>

        {tab === 'memberships' && (
          <Table rows={d.memberships} empty="No memberships yet." columns={[
            { label: 'Plan', render: (m) => m.plan?.name },
            { label: 'Period', render: (m) => `${fmtDate(m.startDate)} → ${fmtDate(m.endDate)}` },
            { label: 'Status', render: (m) => <Badge>{m.status}</Badge> },
            { label: 'Amount', render: (m) => money(m.amount) },
            { label: 'Paid', render: (m) => money(m.paidAmount) },
            { label: 'Due', render: (m) => (m.dueAmount ? <b style={{ color: 'var(--red)' }}>{money(m.dueAmount)}</b> : '—') },
          ]} />
        )}
        {tab === 'payments' && (
          <Table rows={d.payments} empty="No payments yet." columns={[
            { label: 'Invoice', key: 'invoiceNo' },
            { label: 'Date', render: (p) => fmtDate(p.paidAt) },
            { label: 'Amount', render: (p) => money(p.amount) },
            { label: 'Method', key: 'method' },
            { label: 'Status', render: (p) => <Badge>{p.status}</Badge> },
          ]} />
        )}
        {tab === 'attendance' && (
          <Table rows={d.attendance} empty="No visits yet." columns={[
            { label: 'Date', render: (a) => fmtDate(a.checkIn) },
            { label: 'In', render: (a) => fmtTime(a.checkIn) },
            { label: 'Out', render: (a) => (a.checkOut ? fmtTime(a.checkOut) : '—') },
            { label: 'Via', key: 'method' },
          ]} />
        )}
        {tab === 'progress' && <ProgressChart entries={progress} />}
      </div>
      <p className="muted section">Last updated {fmtDateTime(u.updatedAt)}</p>
    </>
  );
}
