import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Empty, Field, Modal, PageHeader, Spinner, fmtDate, useToast } from '../components/ui';

const CONFIG = {
  workouts: { endpoint: '/workouts', one: 'workout plan', title: 'Workout plans', memberTitle: 'My workouts' },
  diets: { endpoint: '/diets', one: 'diet plan', title: 'Diet plans', memberTitle: 'My diet' },
};

const blankDay = () => ({ day: '', focus: '', exercises: [{ name: '', sets: '', reps: '', rest: '' }] });
const blankMeal = () => ({ name: '', time: '', items: '', calories: '' });

export default function Programs({ kind }) {
  const cfg = CONFIG[kind];
  const isWorkout = kind === 'workouts';
  const { user } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const isMember = user.role === 'member';

  const [rows, setRows] = useState(null);
  const [members, setMembers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [filterMember, setFilterMember] = useState(params.get('member') || '');

  const load = useCallback(() => {
    api.get(cfg.endpoint, { params: { member: filterMember || undefined } })
      .then((r) => setRows(r.data))
      .catch((e) => { toast(errMsg(e), 'error'); setRows([]); });
  }, [cfg.endpoint, filterMember, toast]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!isMember) api.get('/users', { params: { role: 'member', status: 'active' } }).then((r) => setMembers(r.data)).catch(() => {});
  }, [isMember]);

  const blank = () => ({
    member: filterMember || '', title: '', goal: '', notes: '', caloriesTarget: '',
    days: [blankDay()], meals: [blankMeal()],
  });

  const openForm = (row) => {
    if (row) {
      setForm({
        member: row.member?._id, title: row.title, goal: row.goal || '', notes: row.notes || '', caloriesTarget: row.caloriesTarget || '',
        days: row.days?.length ? row.days.map((d) => ({ ...d, exercises: d.exercises.map((x) => ({ ...x })) })) : [blankDay()],
        meals: row.meals?.length ? row.meals.map((m) => ({ ...m })) : [blankMeal()],
      });
    } else {
      setForm(blank());
    }
    setEditing(row || {});
  };

  const save = async (e) => {
    e.preventDefault();
    const num = (v) => (v === '' || v == null ? undefined : Number(v));
    const body = { member: form.member, title: form.title, goal: form.goal, notes: form.notes };
    if (isWorkout) {
      body.days = form.days
        .filter((d) => d.day || d.focus || d.exercises.some((x) => x.name))
        .map((d) => ({ day: d.day, focus: d.focus, exercises: d.exercises.filter((x) => x.name).map((x) => ({ ...x, sets: num(x.sets) })) }));
    } else {
      body.caloriesTarget = num(form.caloriesTarget);
      body.meals = form.meals.filter((m) => m.name).map((m) => ({ ...m, calories: num(m.calories) }));
    }
    try {
      if (editing._id) await api.put(`${cfg.endpoint}/${editing._id}`, body);
      else await api.post(cfg.endpoint, body);
      toast('Saved');
      setEditing(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const remove = async (r) => {
    if (!window.confirm('Delete this plan?')) return;
    try {
      await api.delete(`${cfg.endpoint}/${r._id}`);
      toast('Deleted');
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const setDay = (i, patch) => setForm({ ...form, days: form.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const setEx = (i, k, patch) =>
    setDay(i, { exercises: form.days[i].exercises.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
  const setMeal = (i, patch) => setForm({ ...form, meals: form.meals.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  const canEdit = (r) => user.role === 'admin' || String(r.trainer?._id) === String(user._id);

  return (
    <>
      <PageHeader title={isMember ? cfg.memberTitle : cfg.title} subtitle={isMember ? 'Prepared for you by your trainer' : `Create ${cfg.one}s for your members`}>
        {!isMember && (
          <>
            <select className="input" style={{ width: 220 }} value={filterMember} onChange={(e) => setFilterMember(e.target.value)}>
              <option value="">All members</option>
              {members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </select>
            <button className="btn primary" onClick={() => openForm(null)}>+ New {cfg.one}</button>
          </>
        )}
      </PageHeader>

      {!rows && <Spinner />}
      {rows && rows.length === 0 && <div className="card"><Empty>{isMember ? `No ${cfg.one}s assigned yet. Ask your trainer.` : `No ${cfg.one}s yet.`}</Empty></div>}
      {rows?.map((r) => (
        <div className="card" key={r._id}>
          <div className="flex" style={{ justifyContent: 'space-between' }}>
            <div>
              <h2 style={{ marginBottom: 2 }}>{r.title}</h2>
              <div className="muted">
                {!isMember && <>For <b>{r.member?.name}</b> · </>}by {r.trainer?.name} · {fmtDate(r.createdAt)}{r.goal && ` · Goal: ${r.goal}`}
                {!isWorkout && r.caloriesTarget ? ` · ${r.caloriesTarget} kcal/day` : ''}
              </div>
            </div>
            {!isMember && canEdit(r) && (
              <div className="row-actions">
                <button className="btn sm" onClick={() => openForm(r)}>Edit</button>
                <button className="btn sm danger" onClick={() => remove(r)}>Delete</button>
              </div>
            )}
          </div>

          {isWorkout
            ? r.days.map((d, i) => (
                <div className="day-card" key={i}>
                  <b>{d.day}</b> {d.focus && <span className="muted">— {d.focus}</span>}
                  <table className="table" style={{ marginTop: 6 }}>
                    <thead><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>Rest</th></tr></thead>
                    <tbody>{d.exercises.map((x, k) => <tr key={k}><td>{x.name}</td><td>{x.sets ?? '—'}</td><td>{x.reps || '—'}</td><td>{x.rest || '—'}</td></tr>)}</tbody>
                  </table>
                </div>
              ))
            : (
              <table className="table" style={{ marginTop: 10 }}>
                <thead><tr><th>Meal</th><th>Time</th><th>What to eat</th><th>kcal</th></tr></thead>
                <tbody>{r.meals.map((m, i) => <tr key={i}><td><b>{m.name}</b></td><td>{m.time || '—'}</td><td>{m.items}</td><td>{m.calories ?? '—'}</td></tr>)}</tbody>
              </table>
            )}
          {r.notes && <p className="muted" style={{ marginTop: 10 }}>📝 {r.notes}</p>}
        </div>
      ))}

      {editing && (
        <Modal title={`${editing._id ? 'Edit' : 'New'} ${cfg.one}`} onClose={() => setEditing(null)} wide>
          <form className="form-grid" onSubmit={save}>
            <Field label="Member *">
              <select className="input" value={form.member} onChange={(e) => setForm({ ...form, member: e.target.value })} required disabled={!!editing._id}>
                <option value="">Select member…</option>
                {members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Title *"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
            <Field label="Goal"><input className="input" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} /></Field>
            {!isWorkout && <Field label="Daily calories target"><input className="input" type="number" min="0" value={form.caloriesTarget} onChange={(e) => setForm({ ...form, caloriesTarget: e.target.value })} /></Field>}

            {isWorkout ? (
              <div className="full">
                {form.days.map((d, i) => (
                  <div className="day-card" key={i}>
                    <div className="flex">
                      <input className="input" style={{ width: 150 }} placeholder="Day (e.g. Monday)" value={d.day} onChange={(e) => setDay(i, { day: e.target.value })} />
                      <input className="input" style={{ width: 180 }} placeholder="Focus (e.g. Push)" value={d.focus} onChange={(e) => setDay(i, { focus: e.target.value })} />
                      <button type="button" className="btn sm danger" onClick={() => setForm({ ...form, days: form.days.filter((_, j) => j !== i) })}>Remove day</button>
                    </div>
                    {d.exercises.map((x, k) => (
                      <div className="flex" key={k} style={{ marginTop: 6 }}>
                        <input className="input" style={{ flex: 2, minWidth: 140 }} placeholder="Exercise" value={x.name} onChange={(e) => setEx(i, k, { name: e.target.value })} />
                        <input className="input" style={{ width: 70 }} type="number" min="0" placeholder="Sets" value={x.sets ?? ''} onChange={(e) => setEx(i, k, { sets: e.target.value })} />
                        <input className="input" style={{ width: 90 }} placeholder="Reps" value={x.reps || ''} onChange={(e) => setEx(i, k, { reps: e.target.value })} />
                        <input className="input" style={{ width: 80 }} placeholder="Rest" value={x.rest || ''} onChange={(e) => setEx(i, k, { rest: e.target.value })} />
                        <button type="button" className="btn sm" onClick={() => setDay(i, { exercises: d.exercises.filter((_, j) => j !== k) })}>✕</button>
                      </div>
                    ))}
                    <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => setDay(i, { exercises: [...d.exercises, { name: '', sets: '', reps: '', rest: '' }] })}>+ Exercise</button>
                  </div>
                ))}
                <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={() => setForm({ ...form, days: [...form.days, blankDay()] })}>+ Add day</button>
              </div>
            ) : (
              <div className="full">
                {form.meals.map((m, i) => (
                  <div className="flex" key={i} style={{ marginBottom: 6 }}>
                    <input className="input" style={{ width: 130 }} placeholder="Meal" value={m.name} onChange={(e) => setMeal(i, { name: e.target.value })} />
                    <input className="input" style={{ width: 100 }} type="time" value={m.time || ''} onChange={(e) => setMeal(i, { time: e.target.value })} />
                    <input className="input" style={{ flex: 2, minWidth: 160 }} placeholder="Items" value={m.items || ''} onChange={(e) => setMeal(i, { items: e.target.value })} />
                    <input className="input" style={{ width: 80 }} type="number" min="0" placeholder="kcal" value={m.calories ?? ''} onChange={(e) => setMeal(i, { calories: e.target.value })} />
                    <button type="button" className="btn sm" onClick={() => setForm({ ...form, meals: form.meals.filter((_, j) => j !== i) })}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn sm" onClick={() => setForm({ ...form, meals: [...form.meals, blankMeal()] })}>+ Add meal</button>
              </div>
            )}

            <Field label="Notes" full><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <div className="form-actions full">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn primary">Save</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
