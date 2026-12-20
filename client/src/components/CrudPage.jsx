import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { Field, Modal, PageHeader, Table, toInputDate, toInputDateTime, useToast } from './ui';

// Build the editable form state from a record (or blanks for "new")
function initialForm(fields, row) {
  const f = {};
  fields.forEach((fd) => {
    const v = row?.[fd.name];
    if (fd.type === 'date') f[fd.name] = toInputDate(v);
    else if (fd.type === 'datetime') f[fd.name] = toInputDateTime(v);
    else if (fd.type === 'list') f[fd.name] = Array.isArray(v) ? v.join(', ') : '';
    else if (fd.type === 'checkbox') f[fd.name] = v ?? fd.default ?? false;
    else f[fd.name] = v ?? fd.default ?? (fd.type === 'select' ? fd.options?.[0]?.value ?? '' : '');
  });
  return f;
}

function toPayload(fields, form) {
  const p = {};
  fields.forEach((fd) => {
    const v = form[fd.name];
    if (fd.type === 'number') p[fd.name] = v === '' ? null : Number(v);
    else if (fd.type === 'date' || fd.type === 'datetime') p[fd.name] = v === '' ? null : v;
    else if (fd.type === 'list') p[fd.name] = String(v).split(',').map((s) => s.trim()).filter(Boolean);
    else p[fd.name] = v;
  });
  return p;
}

export default function CrudPage({
  title, subtitle, endpoint, columns, fields, canWrite = true, searchable = true, newLabel = 'Add new', emptyText, actions,
}) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, row = edit
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(endpoint, { params: { q: q || undefined } });
      setRows(data);
    } catch (e) {
      toast(errMsg(e), 'error');
      setRows([]);
    }
  }, [endpoint, q, toast]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const openForm = (row) => {
    setForm(initialForm(fields, row));
    setEditing(row || {});
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = toPayload(fields, form);
      if (editing._id) await api.put(`${endpoint}/${editing._id}`, payload);
      else await api.post(endpoint, payload);
      toast('Saved');
      setEditing(null);
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm('Delete this record? This cannot be undone.')) return;
    try {
      await api.delete(`${endpoint}/${row._id}`);
      toast('Deleted');
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const allColumns = [
    ...columns,
    ...(canWrite || actions
      ? [
          {
            label: '',
            render: (r) => (
              <div className="row-actions">
                {actions && actions(r, load)}
                {canWrite && (
                  <>
                    <button className="btn sm" onClick={() => openForm(r)}>Edit</button>
                    <button className="btn sm danger" onClick={() => remove(r)}>Delete</button>
                  </>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader title={title} subtitle={subtitle}>
        {searchable && <input className="input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />}
        {canWrite && <button className="btn primary" onClick={() => openForm(null)}>+ {newLabel}</button>}
      </PageHeader>

      <div className="card">
        <Table columns={allColumns} rows={rows} empty={emptyText} />
      </div>

      {editing && (
        <Modal title={editing._id ? `Edit ${title}` : newLabel} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form-grid">
            {fields.map((fd) => (
              <Field key={fd.name} label={fd.label + (fd.required ? ' *' : '')} full={fd.full || fd.type === 'textarea'}>
                {fd.type === 'select' ? (
                  <select className="input" value={form[fd.name]} onChange={(e) => setForm({ ...form, [fd.name]: e.target.value })} required={fd.required}>
                    {fd.options.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : fd.type === 'textarea' ? (
                  <textarea className="input" rows={3} value={form[fd.name]} onChange={(e) => setForm({ ...form, [fd.name]: e.target.value })} required={fd.required} />
                ) : fd.type === 'checkbox' ? (
                  <input type="checkbox" checked={!!form[fd.name]} onChange={(e) => setForm({ ...form, [fd.name]: e.target.checked })} />
                ) : (
                  <input
                    className="input"
                    type={fd.type === 'datetime' ? 'datetime-local' : fd.type === 'list' ? 'text' : fd.type || 'text'}
                    step={fd.type === 'number' ? fd.step || 'any' : undefined}
                    placeholder={fd.placeholder || (fd.type === 'list' ? 'Comma separated' : '')}
                    value={form[fd.name]}
                    onChange={(e) => setForm({ ...form, [fd.name]: e.target.value })}
                    required={fd.required}
                  />
                )}
              </Field>
            ))}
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
