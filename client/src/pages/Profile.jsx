import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Field, PageHeader, fmtDate, toInputDate, useToast } from '../components/ui';

export default function Profile() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user.name || '', phone: user.phone || '', gender: user.gender || '', dob: toInputDate(user.dob),
    address: user.address || '', healthNotes: user.healthNotes || '', whatsappOptOut: !!user.whatsappOptOut,
    ecName: user.emergencyContact?.name || '', ecPhone: user.emergencyContact?.phone || '',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/me', {
        name: form.name, phone: form.phone, gender: form.gender || undefined, dob: form.dob || null, address: form.address,
        healthNotes: form.healthNotes, whatsappOptOut: !!form.whatsappOptOut, emergencyContact: { name: form.ecName, phone: form.ecPhone },
      });
      await refresh();
      toast('Profile updated');
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const changePw = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/password', pw);
      setPw({ currentPassword: '', newPassword: '' });
      toast('Password changed');
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="My profile" subtitle={`${user.email} · ${user.role} · joined ${fmtDate(user.joinDate)}`} />
      <div className="grid two">
        <form className="card form-grid" onSubmit={save}>
          <h2 className="full">Details</h2>
          <Field label="Full name"><input className="input" value={form.name} onChange={set('name')} required /></Field>
          <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Gender">
            <select className="input" value={form.gender} onChange={set('gender')}><option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select>
          </Field>
          <Field label="Date of birth"><input className="input" type="date" value={form.dob} onChange={set('dob')} /></Field>
          <Field label="Address" full><input className="input" value={form.address} onChange={set('address')} /></Field>
          {user.role === 'member' && (
            <>
              <Field label="Emergency contact"><input className="input" value={form.ecName} onChange={set('ecName')} /></Field>
              <Field label="Emergency phone"><input className="input" value={form.ecPhone} onChange={set('ecPhone')} /></Field>
              <Field label="Health notes / injuries" full><textarea className="input" rows={2} value={form.healthNotes} onChange={set('healthNotes')} /></Field>
            </>
          )}
          {user.role === 'member' && (
            <label className="field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <input type="checkbox" checked={!form.whatsappOptOut} onChange={(e) => setForm({ ...form, whatsappOptOut: !e.target.checked })} />
              <span>Send me renewal reminders and offers on WhatsApp</span>
            </label>
          )}
          <div className="form-actions full"><button className="btn primary">Save changes</button></div>
        </form>

        <div>
          <form className="card form-grid" onSubmit={changePw}>
            <h2 className="full">Change password</h2>
            <Field label="Current password" full><input className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field>
            <Field label="New password" full><input className="input" type="password" minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></Field>
            <div className="form-actions full"><button className="btn primary">Update password</button></div>
          </form>
          {user.role === 'member' && user.memberCode && (
            <div className="card">
              <h2>Member card</h2>
              <div className="qr-box"><QRCodeSVG value={user.memberCode} size={140} /><span className="code">{user.memberCode}</span></div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
