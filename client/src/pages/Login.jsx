import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { errMsg } from '../api';
import AuthShell, { ROLES, ROLE_KEYS } from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import { Icon } from '../components/Icon';

export default function Login() {
  const { user, login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const r = ROLES[role];

  const pick = (key) => {
    setRole(key);
    setError('');
  };

  // Arrow keys move between the three role plates, like a normal radio group
  const onKeys = (e) => {
    const i = ROLE_KEYS.indexOf(role);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') pick(ROLE_KEYS[(i + 1) % 3]);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') pick(ROLE_KEYS[(i + 2) % 3]);
  };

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
    run(() => login(email, password, role));
  };

  const onGoogle = (credential) => run(() => loginWithGoogle(credential, role));

  return (
    <AuthShell role={role}>
      <h1>Welcome back</h1>
      <p className="muted">{r.tagline}</p>

      <div className="role-picker" role="radiogroup" aria-label="Sign in as" onKeyDown={onKeys}>
        {ROLE_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={role === key}
            tabIndex={role === key ? 0 : -1}
            className="plate-btn"
            data-role={key}
            onClick={() => pick(key)}
          >
            <span className="plate-disc"><Icon name={ROLES[key].icon} size={22} /></span>
            {ROLES[key].label}
          </button>
        ))}
      </div>

      {error && <div className="auth-alert" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      <GoogleButton onCredential={onGoogle} onError={setError} />
      <div className="divider"><span>or use your email</span></div>

      <form className="auth-fields" onSubmit={submit}>
        <label className="field">
          Email
          <input className="input" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          Password
          <span className="pw-wrap">
            <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
              <Icon name={show ? 'eyeoff' : 'eye'} size={19} />
            </button>
          </span>
        </label>
        <button className="btn primary auth-submit" disabled={busy}>{busy ? 'Signing in…' : `Sign in as ${r.label.toLowerCase()}`}</button>
      </form>

      <p className="auth-foot">
        {role === 'member' ? (
          <>New to the gym? Continue with Google to join, or <Link to="/register">sign up with email</Link>.</>
        ) : (
          <>Staff accounts are added by your gym admin. Use the Google email they registered.</>
        )}
      </p>
    </AuthShell>
  );
}
