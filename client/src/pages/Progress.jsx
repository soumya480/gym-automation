import { useCallback, useEffect, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errMsg } from '../api';
import { Empty, Field, PageHeader, Table, fmtDate, useToast } from '../components/ui';

export function ProgressChart({ entries }) {
  if (!entries?.length) return <Empty>No measurements recorded yet.</Empty>;
  const data = entries.map((e) => ({ date: fmtDate(e.date), weight: e.weight, bodyFat: e.bodyFat, waist: e.waist }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" /><YAxis domain={['auto', 'auto']} /><Tooltip /><Legend />
        <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#e5452b" strokeWidth={3} connectNulls />
        <Line type="monotone" dataKey="bodyFat" name="Body fat (%)" stroke="#2858d6" strokeWidth={2} connectNulls />
        <Line type="monotone" dataKey="waist" name="Waist (cm)" stroke="#12875a" strokeWidth={2} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

const FIELDS = [
  ['weight', 'Weight (kg)'], ['height', 'Height (cm)'], ['bodyFat', 'Body fat (%)'], ['chest', 'Chest (cm)'],
  ['waist', 'Waist (cm)'], ['hips', 'Hips (cm)'], ['arms', 'Arms (cm)'], ['thighs', 'Thighs (cm)'],
];

export default function Progress() {
  const toast = useToast();
  const [entries, setEntries] = useState(null);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), notes: '' });

  const load = useCallback(() => {
    api.get('/progress').then((r) => setEntries(r.data)).catch((e) => { toast(errMsg(e), 'error'); setEntries([]); });
  }, [toast]);
  useEffect(load, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const body = { date: form.date, notes: form.notes };
    FIELDS.forEach(([k]) => {
      if (form[k] !== undefined && form[k] !== '') body[k] = Number(form[k]);
    });
    try {
      await api.post('/progress', body);
      toast('Entry added');
      setForm({ date: form.date, notes: '' });
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this entry?')) return;
    await api.delete(`/progress/${id}`);
    load();
  };

  return (
    <>
      <PageHeader title="My progress" subtitle="Log your measurements to see the trend" />
      <div className="grid two">
        <div className="card"><h2>Trend</h2><ProgressChart entries={entries} /></div>
        <form className="card form-grid" onSubmit={submit}>
          <h2 className="full">Add measurement</h2>
          <Field label="Date" full><input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
          {FIELDS.map(([k, label]) => (
            <Field key={k} label={label}>
              <input className="input" type="number" step="0.1" min="0" value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </Field>
          ))}
          <Field label="Notes" full><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="form-actions full"><button className="btn primary">Save entry</button></div>
        </form>
      </div>
      <div className="card section">
        <h2>History</h2>
        <Table
          rows={entries && [...entries].reverse()}
          empty="No entries yet."
          columns={[
            { label: 'Date', render: (r) => fmtDate(r.date) },
            { label: 'Weight', render: (r) => r.weight ?? '—' },
            { label: 'BMI', render: (r) => r.bmi ?? '—' },
            { label: 'Body fat', render: (r) => (r.bodyFat != null ? `${r.bodyFat}%` : '—') },
            { label: 'Chest', render: (r) => r.chest ?? '—' },
            { label: 'Waist', render: (r) => r.waist ?? '—' },
            { label: 'Notes', render: (r) => r.notes || '—' },
            { label: '', render: (r) => <button className="btn sm danger" onClick={() => remove(r._id)}>Delete</button> },
          ]}
        />
      </div>
    </>
  );
}
