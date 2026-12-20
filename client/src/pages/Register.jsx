import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { errMsg } from '../api';
import AuthShell from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import { Icon } from '../components/Icon';

export default function Register() {
  const { user, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      navigate('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    run(() => register(form));
  };

  return (
    <AuthShell role="member">
      <h1>Create your account</h1>
      <p className="muted">Join as a member. Your gym will activate your plan at the front desk.</p>

      {error && <div className="auth-alert" role="alert" style={{ margin: '20px 0 16px' }}>{error}</div>}

      <div style={{ marginTop: error ? 0 : 24 }}>
        <GoogleButton text="signup_with" onCredential={(c) => run(() => loginWithGoogle(c, 'member'))} onError={setError} />
      </div>
      <div className="divider"><span>or sign up with email</span></div>

      <form className="auth-fields" onSubmit={submit}>
        <label className="field">
          Full name
          <input className="input" autoComplete="name" value={form.name} onChange={set('name')} required />
        </label>
        <label className="field">
          Email
          <input className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
        </label>
        <label className="field">
          Phone
          <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field">
          Password
          <span className="pw-wrap">
            <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 6 characters" minLength={6} value={form.password} onChange={set('password')} required />
            <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name={show ? 'eyeoff' : 'eye'} size={19} />
            </button>
          </span>
        </label>
        <button className="btn primary auth-submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>

      <p className="auth-foot">Already a member? <Link to="/login">Sign in</Link></p>
    </AuthShell>
  );
}
