import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errMsg } from '../api';
import { useAuth } from '../auth';
import { Icon } from '../components/Icon';
import { Badge, Empty, Spinner, StatCard, fmtDate, fmtDateTime, money, useToast } from '../components/ui';
import { ChartTip, CountUp, GrowBar, KpiCard, LiveStamp, Ring, ago, greeting, useLive, useNow } from '../components/dash';

const PLATES = ['#2858d6', '#12875a', '#e5452b', '#f2b705', '#7a4fd6', '#14a3b8'];
const ACCENT = { admin: '#2858d6', trainer: '#12875a', member: '#e5452b' };
const AXIS = { fill: '#5b677a', fontSize: 13 };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pct = (now, before) => (before > 0 ? ((now - before) / before) * 100 : null);
const dateLine = (now) => now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
const kMoney = (v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : v);
const moneyFmt = (n) => money(Math.round(n));
const tone = (days) => (days <= 2 ? 'urgent' : days <= 4 ? 'warn' : '');

function ExpiringList({ rows, empty }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return rows.map((m) => (
    <Link key={m._id} className="feed-row" to={`/members/${m.member?._id}`}>
      <span className="feed-avatar">{m.member?.name?.[0]?.toUpperCase()}</span>
      <div className="feed-main">
        <b>{m.member?.name}</b>
        <span>{m.plan?.name} · ends {fmtDate(m.endDate)}{m.member?.phone ? ` · ${m.member.phone}` : ''}</span>
        <GrowBar pct={(m.daysLeft / 7) * 100} tone={tone(m.daysLeft)} />
      </div>
      <span className={`days-pill ${tone(m.daysLeft)}`}>{m.daysLeft}d</span>
    </Link>
  ));
}

/* ======================================================= admin */
function AdminDashboard() {
  const { user } = useAuth();
  const { data: d, updatedAt, reload } = useLive('/dashboard/admin', 30000);
  const now = useNow(30000);
  if (!d) return <Spinner />;

  const s = d.stats;
  const m = d.monthly;
  const last = m[m.length - 1];
  const prev = m[m.length - 2] || {};
  const att = d.attendanceSeries;
  const todayCount = att[att.length - 1]?.count ?? 0;
  const yesterday = att[att.length - 2]?.count ?? 0;
  const planTotal = d.planDistribution.reduce((a, x) => a + x.count, 0);
  const soon = d.expiringSoon.length;
  const accent = ACCENT.admin;

  return (
    <>
      <section className="hero-band">
        <div>
          <p className="hero-date">{dateLine(now)} <LiveStamp updatedAt={updatedAt} onRefresh={reload} /></p>
          <h1>{greeting(now)}, {user.name.split(' ')[0]}</h1>
          <p className="hero-line">
            {plural(s.todayCheckins, 'check-in')} so far today
            {soon ? `, and ${plural(soon, 'membership')} ending this week.` : '. No memberships are ending this week.'}
          </p>
          <div className="hero-actions">
            <Link className="btn solid-light" to="/attendance">Open front desk</Link>
            <Link className="btn light" to="/members">Members</Link>
            <Link className="btn light" to="/payments">Record payment</Link>
          </div>
        </div>
        <div className="hero-live">
          <div className="hero-live-num"><CountUp value={s.inside} /></div>
          <div className="hero-live-label"><span className="pulse" /> inside right now</div>
        </div>
      </section>

      <div className="kpis">
        <KpiCard label="Revenue this month" value={s.monthRevenue} format={moneyFmt} delta={pct(last.revenue, prev.revenue)} deltaLabel="vs last month" spark={m.map((x) => x.revenue)} sparkLabel="Revenue, last 6 months" color={accent} />
        <KpiCard label="Active members" value={s.totalMembers} hint={`${s.activeMemberships} active memberships`} delta={pct(last.newMembers, prev.newMembers)} deltaLabel="new members vs last month" spark={m.map((x) => x.newMembers)} sparkLabel="New members, last 6 months" color={accent} />
        <KpiCard label="Check-ins today" value={s.todayCheckins} delta={pct(todayCount, yesterday)} deltaLabel="vs yesterday" spark={att.map((x) => x.count)} sparkLabel="Check-ins, last 14 days" color={accent} />
        <KpiCard label="Pending dues" value={s.pendingDues} format={moneyFmt} hint={`${plural(s.pendingDuesCount, 'membership')} with a balance`} color="#c8302b" />
      </div>

      <div className="stats">
        <StatCard label="Expenses this month" value={<CountUp value={s.monthExpenses} format={moneyFmt} />} />
        <StatCard label="Profit this month" value={<CountUp value={s.monthProfit} format={moneyFmt} />} tone={s.monthProfit >= 0 ? 'good' : 'bad'} />
        <StatCard label="Trainers" value={<CountUp value={s.totalTrainers} />} />
        <StatCard label="Equipment needing attention" value={<CountUp value={s.equipmentIssues} />} tone={s.equipmentIssues ? 'bad' : ''} />
      </div>

      <div className="dash-grid">
        <div className="card span-8">
          <div className="card-head">
            <h2>Revenue and expenses</h2>
            <span className="muted"><span className="key"><i style={{ background: '#12875a' }} />Revenue</span><span className="key"><i style={{ background: '#e5452b' }} />Expenses</span></span>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={m} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#12875a" stopOpacity=".28" /><stop offset="100%" stopColor="#12875a" stopOpacity="0" /></linearGradient>
                <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e5452b" stopOpacity=".2" /><stop offset="100%" stopColor="#e5452b" stopOpacity="0" /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1e6ee" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS} />
              <YAxis tickLine={false} axisLine={false} width={48} tick={AXIS} tickFormatter={kMoney} />
              <Tooltip content={<ChartTip money={money} />} cursor={{ stroke: '#c9d1de' }} />
              <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#12875a" strokeWidth={2.5} fill="url(#gRev)" animationDuration={1200} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#e5452b" strokeWidth={2.5} fill="url(#gExp)" animationDuration={1200} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="card span-4">
          <div className="card-head"><h2>Active plans</h2></div>
          {planTotal ? (
            <>
              <div className="donut">
                <ResponsiveContainer width="100%" height={190}>
                  <PieChart>
                    <Pie data={d.planDistribution} dataKey="count" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none" animationDuration={1100}>
                      {d.planDistribution.map((_, i) => <Cell key={i} fill={PLATES[i % PLATES.length]} />)}
                    </Pie>
                    <Tooltip content={<ChartTip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center"><b><CountUp value={planTotal} /></b><span>memberships</span></div>
              </div>
              {d.planDistribution.map((p, i) => (
                <div className="legend-row" key={p.name}>
                  <i style={{ background: PLATES[i % PLATES.length] }} />{p.name}<b>{p.count}</b><small>{Math.round((p.count / planTotal) * 100)}%</small>
                </div>
              ))}
            </>
          ) : <Empty>No active memberships yet. Assign one from the Memberships page.</Empty>}
        </div>

        <div className="card span-5">
          <div className="card-head"><h2>Check-ins, last 14 days</h2></div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={att} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1e6ee" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ ...AXIS, fontSize: 11 }} interval={1} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={AXIS} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(40,88,214,.06)' }} />
              <Bar dataKey="count" name="Check-ins" radius={[5, 5, 0, 0]} animationDuration={900}>
                {att.map((_, i) => <Cell key={i} fill={accent} fillOpacity={i === att.length - 1 ? 1 : 0.45} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card span-7">
          <div className="card-head"><h2>Ending this week</h2><Link to="/memberships">All memberships</Link></div>
          <ExpiringList rows={d.expiringSoon} empty="No memberships end this week." />
        </div>

        <div className="card span-6">
          <div className="card-head"><h2>Recent payments</h2><Link to="/payments">All payments</Link></div>
          {(d.recentPayments || []).length ? d.recentPayments.map((p) => (
            <div className="feed-row" key={p._id}>
              <span className="feed-avatar">{p.member?.name?.[0]?.toUpperCase()}</span>
              <div className="feed-main"><b>{p.member?.name}</b><span>{p.method} · {ago(p.paidAt, now)}</span></div>
              <span className="feed-side plus">+{money(p.amount)}<small>{p.invoiceNo}</small></span>
            </div>
          )) : <Empty>No payments recorded yet.</Empty>}
        </div>

        <div className="card span-6">
          <div className="card-head"><h2>Recent check-ins</h2><Link to="/attendance">Front desk</Link></div>
          {(d.recentCheckins || []).length ? d.recentCheckins.map((a) => (
            <div className="feed-row" key={a._id}>
              <span className="feed-avatar">{a.member?.name?.[0]?.toUpperCase()}</span>
              <div className="feed-main"><b>{a.member?.name}</b><span>{ago(a.checkIn, now)}</span></div>
              <Badge tone={a.checkOut ? 'gray' : 'green'}>{a.checkOut ? 'left' : 'inside'}</Badge>
            </div>
          )) : <Empty>Nobody has checked in yet.</Empty>}
        </div>
      </div>
    </>
  );
}

/* ======================================================= trainer */
function TrainerDashboard() {
  const { user } = useAuth();
  const { data: d, updatedAt, reload } = useLive('/dashboard/trainer', 45000);
  const now = useNow(30000);
  if (!d) return <Spinner />;
  const st = d.stats;
  const next = d.classes[0];

  return (
    <>
      <section className="hero-band">
        <div>
          <p className="hero-date">{dateLine(now)} <LiveStamp updatedAt={updatedAt} onRefresh={reload} /></p>
          <h1>{greeting(now)}, {user.name.split(' ')[0]}</h1>
          <p className="hero-line">
            {st.myMembers ? `${plural(st.myMembers, 'member')} assigned to you.` : 'No members are assigned to you yet.'}{' '}
            {next ? `Next class: ${next.title}, ${fmtDateTime(next.startsAt)}.` : 'No classes are scheduled.'}
          </p>
          <div className="hero-actions">
            <Link className="btn solid-light" to="/workouts">Write a workout plan</Link>
            <Link className="btn light" to="/classes">Schedule a class</Link>
            <Link className="btn light" to="/members">My members</Link>
          </div>
        </div>
        <div className="hero-live">
          <div className="hero-live-num"><CountUp value={st.todayCheckins} /></div>
          <div className="hero-live-label"><span className="pulse" /> of your members in today</div>
        </div>
      </section>

      <div className="kpis">
        <KpiCard label="My members" value={st.myMembers} />
        <KpiCard label="Checked in today" value={st.todayCheckins} />
        <KpiCard label="Upcoming classes" value={st.upcomingClasses} />
        <KpiCard label="Workout plans written" value={st.workoutPlans} />
      </div>

      <div className="dash-grid">
        <div className="card span-7">
          <div className="card-head"><h2>Your next classes</h2><Link to="/classes">Manage classes</Link></div>
          {d.classes.length ? d.classes.map((c) => (
            <div className="feed-row" key={c._id}>
              <span className="feed-avatar"><Icon name="calendar" size={18} /></span>
              <div className="feed-main">
                <b>{c.title}</b>
                <span>{fmtDateTime(c.startsAt)}{c.location ? ` · ${c.location}` : ''}</span>
                <GrowBar pct={(c.bookedCount / c.capacity) * 100} />
              </div>
              <span className="feed-side">{c.bookedCount}/{c.capacity}<small>booked</small></span>
            </div>
          )) : <Empty>No upcoming classes. Schedule one from the Classes page.</Empty>}
        </div>
        <div className="card span-5">
          <div className="card-head"><h2>Your members ending this week</h2></div>
          <ExpiringList rows={d.expiring} empty="None of your members' plans end this week." />
        </div>
      </div>
    </>
  );
}

/* ======================================================= member */
function MemberDashboard() {
  const toast = useToast();
  const { user } = useAuth();
  const { data: d, updatedAt, reload } = useLive('/dashboard/member', 60000);
  const now = useNow(30000);
  if (!d) return <Spinner />;

  const mem = d.membership;
  const total = mem ? Math.max(1, (new Date(mem.endDate) - new Date(mem.startDate)) / 86400000) : 1;
  const live = mem && ['active', 'frozen'].includes(mem.status);
  const daysLeft = live ? mem.daysLeft : 0;
  const delta = d.progress.first && d.progress.latest && d.progress.first._id !== d.progress.latest._id
    ? (d.progress.latest.weight - d.progress.first.weight).toFixed(1) : null;
  const week = d.week || [];

  const line = !mem
    ? 'You have no membership yet. Pick a plan to start training.'
    : mem.status === 'expired'
      ? 'Your membership has expired. Renew to keep training.'
      : mem.status === 'upcoming'
        ? `Your ${mem.plan?.name} plan starts on ${fmtDate(mem.startDate)}.`
        : `Your ${mem.plan?.name} plan has ${plural(mem.daysLeft, 'day')} left${mem.status === 'frozen' ? ' (frozen)' : ''}.`;

  const selfAction = async (kind) => {
    try {
      await api.post(`/attendance/${kind}`);
      toast(kind === 'check-in' ? 'Checked in. Have a great workout!' : 'Checked out. See you soon!');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <>
      <section className="hero-band">
        <div>
          <p className="hero-date">{dateLine(now)} <LiveStamp updatedAt={updatedAt} onRefresh={reload} /></p>
          <h1>{greeting(now)}, {user.name.split(' ')[0]}</h1>
          <p className="hero-line">{line}</p>
          <div className="hero-actions">
            <Link className="btn solid-light" to="/memberships">{!mem ? 'Choose a plan' : mem.status === 'expired' || daysLeft <= 7 ? 'Renew plan' : 'My membership'}</Link>
            <Link className="btn light" to="/classes">Book a class</Link>
            <Link className="btn light" to="/workouts">My workouts</Link>
            {d.selfCheckin && (
              <>
                <button className="btn light" onClick={() => selfAction('check-in')}>Check in</button>
                <button className="btn light" onClick={() => selfAction('check-out')}>Check out</button>
              </>
            )}
          </div>
        </div>
        <Ring value={live ? daysLeft / total : 0} size={158} stroke={13} color="#fff">
          <span className="ring-num">{live ? <CountUp value={daysLeft} /> : '—'}</span>
          <span className="ring-sub">days left</span>
        </Ring>
      </section>

      <div className="kpis">
        <KpiCard label="Visits this month" value={d.stats.visitsThisMonth} />
        <KpiCard label="Current streak" value={d.stats.streak} format={(n) => plural(Math.round(n), 'day')} />
        <KpiCard label="Total visits" value={d.stats.totalVisits} />
        <KpiCard label="Outstanding dues" value={d.dues} format={moneyFmt} color="#c8302b" hint={d.dues ? 'Pay at the front desk' : 'All paid up'} />
      </div>

      <div className="dash-grid">
        <div className="card span-7">
          <div className="card-head"><h2>This week</h2></div>
          <div className="week">
            {week.map((w, i) => (
              <div key={w.date} className={`day ${w.present ? 'on' : ''} ${i === week.length - 1 ? 'today' : ''}`}>
                <span className="day-dot" style={w.present ? { animationDelay: `${i * 90}ms` } : undefined}>{w.present && <Icon name="tick" size={18} stroke={2.6} />}</span>
                {new Date(`${w.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}
              </div>
            ))}
          </div>
          <p className="streak-line">
            <Icon name="flame" size={20} />
            {d.stats.streak ? <span><b>{plural(d.stats.streak, 'day')}</b> in a row. Keep it going.</span> : <span>No streak yet. Check in today to start one.</span>}
          </p>
        </div>

        <div className="card span-5">
          <div className="card-head"><h2>My check-in QR</h2></div>
          <div className="qr-box">
            <QRCodeSVG value={d.memberCode || 'N/A'} size={150} />
            <span className="code">{d.memberCode}</span>
            <span className="muted">Show this at the front desk</span>
          </div>
          {d.trainer && <p className="muted" style={{ marginTop: 12 }}>Your trainer: <b>{d.trainer.name}</b>{d.trainer.phone ? ` · ${d.trainer.phone}` : ''}</p>}
        </div>

        <div className="card span-6">
          <div className="card-head"><h2>Upcoming classes</h2><Link to="/classes">Schedule</Link></div>
          {d.upcomingClasses.length ? d.upcomingClasses.map((c) => (
            <div className="feed-row" key={c._id}>
              <span className="feed-avatar"><Icon name="calendar" size={18} /></span>
              <div className="feed-main"><b>{c.title}</b><span>{c.trainer?.name}{c.location ? ` · ${c.location}` : ''}</span></div>
              <span className="feed-side">{fmtDateTime(c.startsAt)}</span>
            </div>
          )) : <Empty>No booked classes. <Link to="/classes">Browse the schedule</Link></Empty>}
        </div>

        <div className="card span-6">
          <div className="card-head"><h2>Progress</h2><Link to="/progress">Open</Link></div>
          {d.progress.latest ? (
            <>
              <div className="kpi-value"><CountUp value={d.progress.latest.weight || 0} format={(n) => `${n.toFixed(1)} kg`} /></div>
              <p className="muted" style={{ marginTop: 6 }}>
                {d.progress.latest.bmi ? `BMI ${d.progress.latest.bmi}` : 'Latest weight'}
                {delta !== null ? ` · ${delta > 0 ? '+' : ''}${delta} kg since your first entry` : ''}
              </p>
            </>
          ) : <Empty>No measurements yet. <Link to="/progress">Add your first entry</Link></Empty>}
          <p className="muted" style={{ marginTop: 12 }}>{plural(d.stats.workoutPlans, 'workout plan')} and {plural(d.stats.dietPlans, 'diet plan')} from your trainer.</p>
        </div>

        {d.announcements.length > 0 && (
          <div className="card span-12">
            <div className="card-head"><h2>Announcements</h2></div>
            {d.announcements.map((a) => (
              <div className="feed-row" key={a._id}>
                <span className="feed-avatar"><Icon name="megaphone" size={18} /></span>
                <div className="feed-main"><b>{a.title}</b><span>{a.message}</span></div>
                <span className="feed-side"><small>{fmtDate(a.createdAt)}</small></span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  if (user.role === 'admin') return <AdminDashboard />;
  if (user.role === 'trainer') return <TrainerDashboard />;
  return <MemberDashboard />;
}
