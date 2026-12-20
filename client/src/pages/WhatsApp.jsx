import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { Badge, Field, Modal, PageHeader, StatCard, Table, fmtDateTime, toInputDateTime, useToast } from '../components/ui';

const AUDIENCES = [
  { value: 'all', label: 'All active members' },
  { value: 'active', label: 'Members with a running plan' },
  { value: 'expiring', label: 'Plan ends within 7 days' },
  { value: 'expired', label: 'Plan ended, not renewed (win-back)' },
];
const audienceLabel = (v) => AUDIENCES.find((a) => a.value === v)?.label || v;
const KINDS = { reminder: 'Renewal reminder', lapsed: 'Win-back', birthday: 'Birthday', offer: 'Offer', test: 'Test' };
const TONE = { sent: 'green', delivered: 'green', read: 'green', failed: 'red', skipped: 'amber', simulated: 'gray', queued: 'gray' };

/** Preview of how the message looks on the member's phone */
function Bubble({ text }) {
  return (
    <div className="wa-phone">
      <div className="wa-bubble">{text}<span className="wa-time">now ✓✓</span></div>
    </div>
  );
}

const offerText = (message, gym = 'your gym') => `Hi Amit, a special offer from ${gym}: ${message || '…'} Reply STOP to opt out.`;

function OfferForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(initial);
  const [aud, setAud] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    setAud(null);
    api.get('/whatsapp/offers/audience', { params: { audience: f.audience } }).then((r) => setAud(r.data)).catch(() => {});
  }, [f.audience]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { title: f.title, message: f.message, audience: f.audience, sendAt: f.sendAt ? new Date(f.sendAt).toISOString() : null };
      if (f._id) await api.put(`/whatsapp/offers/${f._id}`, body);
      else await api.post('/whatsapp/offers', body);
      toast(f.sendAt ? 'Offer scheduled' : 'Offer saved as draft');
      onSaved();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={f._id ? 'Edit offer' : 'New offer'} onClose={onClose} wide>
      <form className="form-grid" onSubmit={save}>
        <Field label="Offer name (only you see this)" full><input className="input" value={f.title} onChange={set('title')} placeholder="New Year 20% off" required /></Field>
        <Field label="Send to">
          <select className="input" value={f.audience} onChange={set('audience')}>{AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
        </Field>
        <Field label="Send automatically at (optional)"><input className="input" type="datetime-local" value={f.sendAt} onChange={set('sendAt')} /></Field>
        {aud && (
          <p className="muted full" style={{ margin: 0 }}>
            <b>{aud.reachable}</b> of {aud.total} members can receive this (valid phone number, not opted out){aud.sample.length ? `, e.g. ${aud.sample.join(', ')}` : ''}.
          </p>
        )}
        <Field label={`Offer message (${f.message.length}/400)`} full>
          <textarea className="input" rows={3} maxLength={400} value={f.message} onChange={set('message')} placeholder="Renew this week and get 20% off any plan. Valid till 31 Jan." required />
        </Field>
        <div className="full"><Bubble text={offerText(f.message)} /></div>
        <div className="form-actions full">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{f.sendAt ? 'Schedule offer' : 'Save draft'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Offers({ configured }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);

  const load = useCallback(async () => {
    try { setRows((await api.get('/whatsapp/offers')).data); } catch (e) { toast(errMsg(e), 'error'); setRows([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  // while something is being sent, refresh so the numbers appear
  useEffect(() => {
    if (!rows?.some((o) => o.status === 'sending')) return undefined;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [rows, load]);

  const send = async (o) => {
    if (!window.confirm(`Send "${o.title}" now to: ${audienceLabel(o.audience)}?${configured ? '' : '\n\nTest mode: nothing will actually be sent.'}`)) return;
    try { await api.post(`/whatsapp/offers/${o._id}/send`); toast('Sending started'); load(); } catch (e) { toast(errMsg(e), 'error'); }
  };
  const remove = async (o) => {
    if (!window.confirm(`Delete "${o.title}"?`)) return;
    try { await api.delete(`/whatsapp/offers/${o._id}`); load(); } catch (e) { toast(errMsg(e), 'error'); }
  };

  return (
    <>
      <div className="row-actions" style={{ marginBottom: 12 }}>
        <button className="btn primary" onClick={() => setForm({ title: '', message: '', audience: 'all', sendAt: '' })}>New offer</button>
      </div>
      <Table
        rows={rows}
        empty="No offers yet. Create one and schedule it, or send it right away."
        columns={[
          { label: 'Offer', render: (o) => <><b>{o.title}</b><div className="muted small">{o.message}</div></> },
          { label: 'Audience', render: (o) => audienceLabel(o.audience) },
          { label: 'When', render: (o) => (o.status === 'sent' ? fmtDateTime(o.sentAt) : o.sendAt ? fmtDateTime(o.sendAt) : '—') },
          { label: 'Status', render: (o) => <Badge tone={{ sent: 'green', scheduled: 'amber', sending: 'amber', draft: 'gray' }[o.status]}>{o.status}</Badge> },
          {
            label: 'Result',
            render: (o) => (o.status === 'sent'
              ? `${o.stats.sent + o.stats.simulated} of ${o.stats.total}${o.stats.simulated ? ' (test mode)' : ''}${o.stats.failed ? ` · ${o.stats.failed} failed` : ''}${o.stats.skipped ? ` · ${o.stats.skipped} skipped` : ''}`
              : '—'),
          },
          {
            label: '',
            render: (o) => (
              <div className="row-actions">
                {['draft', 'scheduled'].includes(o.status) && <button className="btn sm primary" onClick={() => send(o)}>Send now</button>}
                {['draft', 'scheduled'].includes(o.status) && <button className="btn sm" onClick={() => setForm({ ...o, sendAt: toInputDateTime(o.sendAt) })}>Edit</button>}
                {o.status !== 'sending' && <button className="btn sm danger" onClick={() => remove(o)}>Delete</button>}
              </div>
            ),
          },
        ]}
      />
      {form && <OfferForm initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
    </>
  );
}

function Activity({ status }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [kind, setKind] = useState('');
  useEffect(() => {
    api.get('/whatsapp/log', { params: { kind: kind || undefined } }).then((r) => setRows(r.data)).catch((e) => { toast(errMsg(e), 'error'); setRows([]); });
  }, [kind, toast]);
  const n = status?.last24h || {};
  return (
    <>
      <div className="stats" style={{ marginBottom: 14 }}>
        <StatCard label="Sent, last 24 h" value={(n.sent || 0) + (n.delivered || 0) + (n.read || 0)} />
        <StatCard label="Delivered / read" value={(n.delivered || 0) + (n.read || 0)} />
        <StatCard label="Failed" value={n.failed || 0} tone={n.failed ? 'bad' : ''} />
        <StatCard label="Test mode (not sent)" value={n.simulated || 0} />
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Automatic messages {status?.autoReminders ? '' : '(turned off)'}</h2>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          Every day at 10:00 am, members get a renewal reminder 7, 3 and 1 days before their plan ends and on the last day,
          a win-back message 3 days after it ended without renewal, and a birthday wish. Each message is sent only once.
          Members who reply STOP, or switch it off in their profile, are skipped.
        </p>
      </div>
      <div className="row-actions" style={{ marginBottom: 12 }}>
        <select className="input" style={{ width: 200 }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All message types</option>
          {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <Table
        rows={rows}
        empty="Nothing sent yet."
        columns={[
          { label: 'Time', render: (r) => fmtDateTime(r.createdAt) },
          { label: 'Member', render: (r) => r.member?.name || r.to || '—' },
          { label: 'Type', render: (r) => KINDS[r.kind] || r.kind },
          { label: 'Message', render: (r) => <span className="muted small">{r.text}</span> },
          { label: 'Status', render: (r) => <Badge tone={TONE[r.status]}>{r.status === 'simulated' ? 'test mode' : r.status}</Badge> },
          { label: 'Note', render: (r) => r.error || '' },
        ]}
      />
    </>
  );
}

function Manual() {
  const toast = useToast();
  const [audience, setAudience] = useState('expiring');
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState(null);
  useEffect(() => {
    setRows(null);
    api.get('/whatsapp/manual', { params: { audience, message: message || undefined } })
      .then((r) => setRows(r.data)).catch((e) => { toast(errMsg(e), 'error'); setRows([]); });
  }, [audience, message, toast]);
  const needsMessage = ['all', 'active'].includes(audience) && !message;
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        No API needed: each button opens WhatsApp (Web or the app) with the message already typed. You press send.
      </p>
      <div className="form-grid" style={{ marginBottom: 12 }}>
        <Field label="Who">
          <select className="input" value={audience} onChange={(e) => setAudience(e.target.value)}>{AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
        </Field>
        <Field label={['all', 'active'].includes(audience) ? 'Message (required for this group)' : 'Custom message (optional)'}>
          <input className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Leave empty to use the renewal reminder" />
        </Field>
      </div>
      <Table
        rows={needsMessage ? [] : rows}
        empty={needsMessage ? 'Type a message above to see who it goes to.' : 'Nobody to message in this group.'}
        columns={[
          { label: 'Member', render: (r) => <b>{r.name}</b> },
          { label: 'Phone', render: (r) => `+${r.phone}` },
          { label: 'Message', render: (r) => <span className="muted small">{r.text}</span> },
          { label: '', render: (r) => <a className="btn sm primary" href={r.link} target="_blank" rel="noreferrer">Open WhatsApp</a> },
        ]}
      />
    </>
  );
}

function Setup({ status }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`card wa-banner ${status.configured ? 'live' : ''}`}>
      <div>
        <b>{status.configured ? 'WhatsApp is connected.' : 'Test mode: messages are recorded but not sent.'}</b>
        <span className="muted"> {status.configured ? 'Messages go out through your WhatsApp Business number.' : 'Everything below works, so you can try it safely. Connect a WhatsApp Business number to send for real.'}</span>
      </div>
      <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Message templates'}</button>
      {open && (
        <div className="wa-templates">
          <p className="muted" style={{ margin: '0 0 10px' }}>
            WhatsApp only allows business-started chats using templates approved by Meta. In WhatsApp Manager, create these three (language: English) using exactly these names and texts:
          </p>
          {status.templates.map((t) => (
            <div key={t.key} className="wa-tpl">
              <div><b><code>{t.name}</code></b> <Badge tone="gray">{t.category.toLowerCase()}</Badge></div>
              <code className="wa-tpl-body">{t.body}</code>
              <div className="muted small">Sample values: {t.example.join(' | ')}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TestSend({ onClose }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/whatsapp/test', { phone });
      toast(data.status === 'sent' ? 'Test message sent' : data.status === 'simulated' ? 'Test mode: recorded, not sent' : data.status === 'failed' ? 'Sending failed, see the Activity tab' : `Result: ${data.status}`, data.status === 'failed' ? 'error' : undefined);
      onClose();
    } catch (err) { toast(errMsg(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal title="Send a test message" onClose={onClose}>
      <form className="form-grid" onSubmit={go}>
        <Field label="Your WhatsApp number" full><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98300 12345" required /></Field>
        <div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Send test</button></div>
      </form>
    </Modal>
  );
}

export default function WhatsApp() {
  const toast = useToast();
  const [tab, setTab] = useState('offers');
  const [status, setStatus] = useState(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => { api.get('/whatsapp/status').then((r) => setStatus(r.data)).catch((e) => toast(errMsg(e), 'error')); }, [toast, tab]);

  return (
    <>
      <PageHeader title="WhatsApp" subtitle="Renewal reminders and offers, sent automatically">
        <button className="btn" onClick={() => setTesting(true)}>Send test</button>
      </PageHeader>
      {status && <Setup status={status} />}
      <div className="tabs" style={{ marginTop: 14 }}>
        {[['offers', 'Offers'], ['activity', 'Activity'], ['manual', 'Send manually']].map(([k, l]) => (
          <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'offers' && <Offers configured={!!status?.configured} />}
      {tab === 'activity' && <Activity status={status} />}
      {tab === 'manual' && <Manual />}
      {testing && <TestSend onClose={() => setTesting(false)} />}
    </>
  );
}
