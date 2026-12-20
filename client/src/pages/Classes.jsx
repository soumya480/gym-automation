import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Badge, Field, Modal, PageHeader, Table, fmtDateTime, fmtTime, toInputDateTime, useToast } from '../components/ui';

const blank = (trainer = '') => {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(18, 0, 0, 0);
  const end = new Date(start.getTime() + 3600000);
  return { title: '', description: '', trainer, startsAt: toInputDateTime(start), endsAt: toInputDateTime(end), capacity: 20, location: '' };
};

export default function Classes() {
  const { user } = useAuth();
  const toast = useToast();
  const isMember = user.role === 'member';
  const canManage = user.role !== 'member';

  const [rows, setRows] = useState(null);
  const [trainers, setTrainers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank());
  const [roster, setRoster] = useState(null);

  const load = useCallback(() => {
    api.get('/classes').then((r) => setRows(r.data)).catch((e) => { toast(errMsg(e), 'error'); setRows([]); });
  }, [toast]);
  useEffect(load, [load]);

  useEffect(() => {
    if (user.role === 'admin') api.get('/users', { params: { role: 'trainer', status: 'active' } }).then((r) => setTrainers(r.data)).catch(() => {});
  }, [user.role]);

  const openForm = (row) => {
    if (row) {
      setForm({
        title: row.title, description: row.description || '', trainer: row.trainer?._id || '',
        startsAt: toInputDateTime(row.startsAt), endsAt: toInputDateTime(row.endsAt), capacity: row.capacity, location: row.location || '',
      });
    } else {
      setForm(blank(user.role === 'trainer' ? user._id : trainers[0]?._id || ''));
    }
    setEditing(row || {});
  };

  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...form,
      capacity: Number(form.capacity),
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: new Date(form.endsAt).toISOString(),
    };
    try {
      if (editing._id) await api.put(`/classes/${editing._id}`, body);
      else await api.post('/classes', body);
      toast('Class saved');
      setEditing(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const call = async (fn, okMsg) => {
    try {
      await fn();
      toast(okMsg);
      load();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const showRoster = async (c) => {
    try {
      const { data } = await api.get(`/classes/${c._id}/bookings`);
      setRoster({ cls: c, list: data });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  const mine = (c) => user.role === 'admin' || String(c.trainer?._id) === String(user._id);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const columns = [
    { label: 'Class', render: (c) => <><b>{c.title}</b>{c.description && <div className="muted">{c.description}</div>}</> },
    { label: 'When', render: (c) => <>{fmtDateTime(c.startsAt)} – {fmtTime(c.endsAt)}</> },
    { label: 'Trainer', render: (c) => c.trainer?.name },
    { label: 'Location', render: (c) => c.location || '—' },
    { label: 'Booked', render: (c) => `${c.bookedCount}/${c.capacity}` },
    { label: 'Status', render: (c) => <Badge>{c.status}</Badge> },
    {
      label: '',
      render: (c) => {
        const started = new Date(c.startsAt) <= new Date();
        if (isMember) {
          if (c.status !== 'scheduled' || started) return null;
          return c.isBooked ? (
            <button className="btn sm danger" onClick={() => call(() => api.delete(`/classes/${c._id}/book`), 'Booking cancelled')}>Cancel booking</button>
          ) : (
            <button className="btn sm primary" disabled={c.bookedCount >= c.capacity} onClick={() => call(() => api.post(`/classes/${c._id}/book`), 'Class booked!')}>
              {c.bookedCount >= c.capacity ? 'Full' : 'Book'}
            </button>
          );
        }
        if (!mine(c)) return null;
        return (
          <div className="row-actions">
            <button className="btn sm" onClick={() => showRoster(c)}>Roster</button>
            {c.status === 'scheduled' && (
              <>
                <button className="btn sm" onClick={() => openForm(c)}>Edit</button>
                <button className="btn sm danger" onClick={() => window.confirm('Cancel this class and notify booked members?') && call(() => api.delete(`/classes/${c._id}`), 'Class cancelled')}>Cancel</button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader title="Classes" subtitle={isMember ? 'Book your spot in upcoming group sessions' : 'Schedule and manage group sessions'}>
        {canManage && <button className="btn primary" onClick={() => openForm(null)}>+ Schedule class</button>}
      </PageHeader>
      <div className="card"><Table columns={columns} rows={rows} empty="No upcoming classes." /></div>

      {editing && (
        <Modal title={editing._id ? 'Edit class' : 'Schedule class'} onClose={() => setEditing(null)}>
          <form className="form-grid" onSubmit={save}>
            <Field label="Title *" full><input className="input" value={form.title} onChange={set('title')} required /></Field>
            {user.role === 'admin' && (
              <Field label="Trainer *" full>
                <select className="input" value={form.trainer} onChange={set('trainer')} required>
                  <option value="">Select trainer…</option>
                  {trainers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Starts *"><input className="input" type="datetime-local" value={form.startsAt} onChange={set('startsAt')} required /></Field>
            <Field label="Ends *"><input className="input" type="datetime-local" value={form.endsAt} onChange={set('endsAt')} required /></Field>
            <Field label="Capacity"><input className="input" type="number" min="1" value={form.capacity} onChange={set('capacity')} /></Field>
            <Field label="Location"><input className="input" value={form.location} onChange={set('location')} /></Field>
            <Field label="Description" full><textarea className="input" rows={2} value={form.description} onChange={set('description')} /></Field>
            <div className="form-actions full">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn primary">Save</button>
            </div>
          </form>
        </Modal>
      )}

      {roster && (
        <Modal title={`Roster: ${roster.cls.title}`} onClose={() => setRoster(null)}>
          <Table rows={roster.list} empty="Nobody has booked yet." columns={[
            { label: 'Member', render: (b) => b.member?.name },
            { label: 'Code', render: (b) => <span className="code">{b.member?.memberCode}</span> },
            { label: 'Phone', render: (b) => b.member?.phone || '—' },
          ]} />
        </Modal>
      )}
    </>
  );
}
