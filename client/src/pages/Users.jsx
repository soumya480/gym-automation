import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, Field, Modal, PageHeader, Table, fmtDate, toInputDate, useToast } from '../components/ui';

const blank = (role) => ({
  name: '', email: '', phone: '', password: '', role, gender: '', dob: '', address: '', healthNotes: '',
  trainer: '', specialization: '', salary: '', status: 'active', ecName: '', ecPhone: '',
});

export default function Users({ role }) {
  const toast = useToast();
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const label = role === 'member' ? 'Member' : 'Trainer';

  const [rows, setRows] = useState(null);
  const [trainers, setTrainers] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank(role));
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/users', { params: { role, q: q || undefined, status: status || undefined } });
      setRows(data);
    } catch (e) {
      toast(errMsg(e), 'error');
      setRows([]);
    }
  }, [role, q, status, toast]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (isAdmin && role === 'member') api.get('/users', { params: { role: 'trainer', status: 'active' } }).then((r) => setTrainers(r.data)).catch(() => {});
  }, [isAdmin, role]);

  const openForm = (row) => {
    setForm(
      row
        ? {
            ...blank(role), ...row, password: '', dob: toInputDate(row.dob), trainer: row.trainer?._id || '',
            salary: row.salary ?? '', gender: row.gender || '', ecName: row.emergencyContact?.name || '', ecPhone: row.emergencyContact?.phone || '',
          }
        : blank(role)
    );
    setEditing(row || {});
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    const body = {
      name: form.name, email: form.email, phone: form.phone, role, gender: form.gender || undefined, dob: form.dob || null,
      address: form.address, healthNotes: form.healthNotes, status: form.status,
      emergencyContact: { name: form.ecName, phone: form.ecPhone },
    };
    if (role === 'member') body.trainer = form.trainer || null;
    if (role === 'trainer') {
      body.specialization = form.specialization;
      body.salary = form.salary === '' ? null : Number(form.salary);
    }
    if (form.password) body.password = form.password;
    try {
      if (editing._id) await api.put(`/users/${editing._id}`, body);
      else await api.post('/users', body);
      toast(`${label} saved`);
      setEditing(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (row) => {
    if (!window.confirm(`Deactivate ${row.name}? They will no longer be able to log in. History is kept.`)) return;
    try {
      await api.delete(`/users/${row._id}`);
      toast('Deactivated');
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const columns = [
    { label: 'Name', render: (r) => (role === 'member' ? <Link to={`/members/${r._id}`}><b>{r.name}</b></Link> : <b>{r.name}</b>) },
    ...(role === 'member' ? [{ label: 'Code', render: (r) => <span className="code">{r.memberCode}</span> }] : []),
    { label: 'Phone', render: (r) => r.phone || '—' },
    { label: 'Email', key: 'email' },
    ...(role === 'member'
      ? [
          { label: 'Plan', render: (r) => (r.membership ? <>{r.membership.plan?.name} <Badge>{r.membership.status}</Badge></> : <span className="muted">none</span>) },
          { label: 'Ends', render: (r) => (r.membership ? fmtDate(r.membership.endDate) : '—') },
          { label: 'Trainer', render: (r) => r.trainer?.name || '—' },
        ]
      : [{ label: 'Specialization', render: (r) => r.specialization || '—' }]),
    { label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
    ...(isAdmin
      ? [{
          label: '',
          render: (r) => (
            <div className="row-actions">
              <button className="btn sm" onClick={() => openForm(r)}>Edit</button>
              {r.status === 'active' && <button className="btn sm danger" onClick={() => deactivate(r)}>Deactivate</button>}
            </div>
          ),
        }]
      : []),
  ];

  return (
    <>
      <PageHeader title={isAdmin ? `${label}s` : 'My members'} subtitle={role === 'member' ? 'Search by name, phone, email or member code' : 'Gym staff'}>
        <input className="input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: 130 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
        {isAdmin && <button className="btn primary" onClick={() => openForm(null)}>+ Add {label.toLowerCase()}</button>}
      </PageHeader>

      <div className="card"><Table columns={columns} rows={rows} empty={`No ${label.toLowerCase()}s found.`} /></div>

      {editing && (
        <Modal title={editing._id ? `Edit ${label}` : `Add ${label}`} onClose={() => setEditing(null)} wide>
          <form className="form-grid" onSubmit={save}>
            <Field label="Full name *"><input className="input" value={form.name} onChange={set('name')} required /></Field>
            <Field label="Email *"><input className="input" type="email" value={form.email} onChange={set('email')} required /></Field>
            <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
            <Field label={editing._id ? 'New password (leave blank to keep)' : 'Password (blank if they will use Google)'}>
              <input className="input" type="password" minLength={6} value={form.password} onChange={set('password')} />
            </Field>
            <Field label="Gender">
              <select className="input" value={form.gender} onChange={set('gender')}>
                <option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
              </select>
            </Field>
            <Field label="Date of birth"><input className="input" type="date" value={form.dob} onChange={set('dob')} /></Field>
            {role === 'member' && (
              <Field label="Assigned trainer">
                <select className="input" value={form.trainer} onChange={set('trainer')}>
                  <option value="">Unassigned</option>
                  {trainers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                </select>
              </Field>
            )}
            {role === 'trainer' && (
              <>
                <Field label="Specialization"><input className="input" value={form.specialization} onChange={set('specialization')} /></Field>
                <Field label="Monthly salary (₹)"><input className="input" type="number" min="0" value={form.salary} onChange={set('salary')} /></Field>
              </>
            )}
            <Field label="Status">
              <select className="input" value={form.status} onChange={set('status')}><option value="active">Active</option><option value="inactive">Inactive</option></select>
            </Field>
            <Field label="Address" full><input className="input" value={form.address} onChange={set('address')} /></Field>
            {role === 'member' && (
              <>
                <Field label="Emergency contact name"><input className="input" value={form.ecName} onChange={set('ecName')} /></Field>
                <Field label="Emergency contact phone"><input className="input" value={form.ecPhone} onChange={set('ecPhone')} /></Field>
                <Field label="Health notes / injuries" full><textarea className="input" rows={2} value={form.healthNotes} onChange={set('healthNotes')} /></Field>
              </>
            )}
            <div className="form-actions full">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
