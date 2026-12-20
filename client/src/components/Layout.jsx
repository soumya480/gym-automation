import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import { Icon, Logo } from './Icon';

const NAV = {
  admin: [
    ['/', 'grid', 'Dashboard'], ['/members', 'users', 'Members'], ['/trainers', 'usercheck', 'Trainers'], ['/plans', 'tag', 'Plans'],
    ['/memberships', 'idcard', 'Memberships'], ['/payments', 'rupee', 'Payments'], ['/attendance', 'check', 'Attendance'],
    ['/classes', 'calendar', 'Classes'], ['/workouts', 'dumbbell', 'Workout plans'], ['/diets', 'apple', 'Diet plans'],
    ['/equipment', 'wrench', 'Equipment'], ['/expenses', 'receipt', 'Expenses'], ['/announcements', 'megaphone', 'Announcements'], ['/whatsapp', 'chat', 'WhatsApp'],
  ],
  trainer: [
    ['/', 'grid', 'Dashboard'], ['/members', 'users', 'My members'], ['/attendance', 'check', 'Attendance'], ['/classes', 'calendar', 'Classes'],
    ['/workouts', 'dumbbell', 'Workout plans'], ['/diets', 'apple', 'Diet plans'], ['/equipment', 'wrench', 'Equipment'], ['/announcements', 'megaphone', 'Announcements'],
  ],
  member: [
    ['/', 'grid', 'Dashboard'], ['/memberships', 'idcard', 'My membership'], ['/payments', 'rupee', 'Payments'], ['/attendance', 'check', 'Attendance'],
    ['/classes', 'calendar', 'Classes'], ['/workouts', 'dumbbell', 'My workouts'], ['/diets', 'apple', 'My diet'], ['/progress', 'trend', 'Progress'],
    ['/announcements', 'megaphone', 'Announcements'],
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    let alive = true;
    const poll = () => api.get('/notifications').then(({ data }) => alive && setUnread(data.unread)).catch(() => {});
    poll();
    const t = setInterval(poll, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [location.pathname]);

  return (
    <div className="app" data-role={user.role}>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand"><Logo size={30} /> GymHub</div>
        <nav>
          {NAV[user.role].map(([to, icon, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon name={icon} /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-label="Open menu"><Icon name="menu" size={22} /></button>
          <div className="spacer" />
          <button className="icon-btn" onClick={() => navigate('/notifications')} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Icon name="bell" size={21} />
            {unread > 0 && <b className="dot">{unread > 9 ? '9+' : unread}</b>}
          </button>
          <button className="user-chip" onClick={() => navigate('/profile')}>
            <span className="avatar">
              {user.avatar ? <img src={user.avatar} alt="" referrerPolicy="no-referrer" /> : user.name?.[0]?.toUpperCase()}
            </span>
            <span className="who">{user.name}<small>{user.role}</small></span>
          </button>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out"><Icon name="logout" size={20} /></button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
