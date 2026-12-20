import { useEffect, useRef } from 'react';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// Load Google's sign-in script once for the whole app
let scriptPromise;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = resolve;
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load Google sign-in. Check your internet connection.'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

const LABELS = { signin_with: 'Sign in with Google', signup_with: 'Sign up with Google', continue_with: 'Continue with Google' };

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.4 42.6 14.5 48 24 48z" />
  </svg>
);

/**
 * "Continue with Google" button.
 * Google's own button changes its label to "Continue as <name>" for anyone already signed in to Google in
 * that browser. To keep the label the same for everyone, we show our own button face and lay Google's real
 * button over it, fully transparent: the click still goes to Google, so sign-in is exactly as secure.
 * onCredential(idToken) is called after the person picks an account.
 */
export default function GoogleButton({ onCredential, onError, text = 'continue_with' }) {
  const box = useRef(null);
  const latest = useRef(onCredential);
  latest.current = onCredential; // always call the newest handler (it knows the selected role)

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let cancelled = false;
    loadGoogle()
      .then(() => {
        if (cancelled || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (res) => latest.current(res.credential),
        });
        // Google's button is at most 400px wide; stretch the invisible one to cover our full-width face
        const full = box.current.parentElement.offsetWidth || 380;
        const w = Math.min(400, Math.max(200, full));
        box.current.style.width = `${w}px`;
        box.current.style.transformOrigin = '0 0';
        box.current.style.transform = `scaleX(${full / w})`;
        window.google.accounts.id.renderButton(box.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text,
          logo_alignment: 'left',
          width: w,
          locale: 'en',
        });
      })
      .catch((e) => onError && onError(e.message));
    return () => {
      cancelled = true;
    };
  }, [text, onError]);

  if (!CLIENT_ID) {
    return (
      <div className="auth-alert">
        Google sign-in isn't set up yet. Add <code>VITE_GOOGLE_CLIENT_ID</code> to <code>client/.env</code> and restart the app.
      </div>
    );
  }
  return (
    <div className="google-btn">
      <div className="google-face" aria-hidden="true"><GoogleG /><span>{LABELS[text] || LABELS.continue_with}</span></div>
      <div ref={box} className="google-real" />
    </div>
  );
}
