import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import MemberDetail from './pages/MemberDetail';
import Plans from './pages/Plans';
import Memberships from './pages/Memberships';
import Payments from './pages/Payments';
import Attendance from './pages/Attendance';
import Classes from './pages/Classes';
import Programs from './pages/Programs';
import Progress from './pages/Progress';
import Equipment from './pages/Equipment';
import Expenses from './pages/Expenses';
import Announcements from './pages/Announcements';
import WhatsApp from './pages/WhatsApp';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import Invoice from './pages/Invoice';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user ? children : <Navigate to="/login" replace />;
}

function Role({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/invoice/:id" element={<RequireAuth><Invoice /></RequireAuth>} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="members" element={<Role roles={['admin', 'trainer']}><Users role="member" /></Role>} />
        <Route path="members/:id" element={<Role roles={['admin', 'trainer']}><MemberDetail /></Role>} />
        <Route path="trainers" element={<Role roles={['admin']}><Users role="trainer" /></Role>} />
        <Route path="plans" element={<Role roles={['admin']}><Plans /></Role>} />
        <Route path="memberships" element={<Memberships />} />
        <Route path="payments" element={<Role roles={['admin', 'member']}><Payments /></Role>} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="classes" element={<Classes />} />
        <Route path="workouts" element={<Programs kind="workouts" />} />
        <Route path="diets" element={<Programs kind="diets" />} />
        <Route path="progress" element={<Role roles={['member']}><Progress /></Role>} />
        <Route path="equipment" element={<Role roles={['admin', 'trainer']}><Equipment /></Role>} />
        <Route path="expenses" element={<Role roles={['admin']}><Expenses /></Role>} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="whatsapp" element={<Role roles={['admin']}><WhatsApp /></Role>} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
