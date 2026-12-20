import { lazy, Suspense, useState } from 'react';
import { Icon, Logo } from './Icon';

// Copy for each role on the sign-in page. Edit the text here to match your gym.
export const ROLES = {
  admin: {
    label: 'Admin',
    icon: 'shield',
    headline: 'Run the whole gym from one screen',
    tagline: 'Sign in with your admin account.',
    points: ['Collect payments and print invoices', 'See revenue, dues and expiring plans', 'Manage trainers, classes and equipment'],
  },
  trainer: {
    label: 'Trainer',
    icon: 'dumbbell',
    headline: 'Plan the session, skip the paperwork',
    tagline: 'Sign in with your trainer account.',
    points: ['Write workout and diet plans', "See who's booked into your classes", "Track each member's progress"],
  },
  member: {
    label: 'Member',
    icon: 'user',
    headline: 'Show up. We keep count.',
    tagline: 'Sign in to your member account.',
    points: ['Check in with your QR code', 'Book classes and build your streak', 'Renew your plan online'],
  },
};

export const ROLE_KEYS = Object.keys(ROLES);

// A barbell plate: the hero artwork. It turns when the role changes and takes the role colour.
function Plate({ turns }) {
  const text = 'GYMHUB   20 KG   GYMHUB   20 KG   GYMHUB   20 KG   ';
  return (
    <svg className="plate" viewBox="0 0 600 600" style={{ transform: `rotate(${turns * 120}deg)` }} aria-hidden="true">
      <defs>
        <path id="plate-ring" d="M300,300 m-246,0 a246,246 0 1,1 492,0 a246,246 0 1,1 -492,0" />
      </defs>
      <circle className="plate-body" cx="300" cy="300" r="296" />
      <circle cx="300" cy="300" r="272" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="3" />
      <circle cx="300" cy="300" r="222" fill="rgba(0,0,0,.14)" />
      <text fill="rgba(255,255,255,.78)" fontFamily="'Barlow Condensed', sans-serif" fontWeight="600" fontSize="34" letterSpacing="6">
        <textPath href="#plate-ring" textLength="1520" lengthAdjust="spacing">{text}</textPath>
      </text>
      <circle cx="300" cy="300" r="150" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="3" />
      <circle cx="300" cy="300" r="78" fill="rgba(0,0,0,.28)" />
      <circle cx="300" cy="300" r="34" fill="#0f1724" />
    </svg>
  );
}

// The 3D scene is loaded on demand so it never slows down the rest of the app
const GymScene = lazy(() => import('./GymScene'));

function webglSupported() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}

export default function AuthShell({ role, children }) {
  const r = ROLES[role];
  const [canGL, setCanGL] = useState(webglSupported);
  const [ready, setReady] = useState(false);
  return (
    <div className="auth" data-role={role}>
      <section className="auth-hero">
        <div className="auth-brand"><Logo size={32} /> GymHub</div>
        {/* flat plate artwork: shown while the 3D scene loads, and if 3D is not available */}
        {!(canGL && ready) && <Plate turns={ROLE_KEYS.indexOf(role)} />}
        {canGL && (
          <Suspense fallback={null}>
            <GymScene role={role} onReady={() => setReady(true)} onFail={() => setCanGL(false)} />
          </Suspense>
        )}
        <div className="auth-copy swap" key={role}>
          <h2>{r.headline}</h2>
          <ul>
            {r.points.map((p) => (
              <li key={p}><Icon name="tick" size={18} stroke={2.4} />{p}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-form">{children}</div>
      </section>
    </div>
  );
}
