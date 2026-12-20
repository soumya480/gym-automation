import CrudPage from '../components/CrudPage';
import { useAuth } from '../auth';
import { Badge, fmtDate } from '../components/ui';

export default function Announcements() {
  const { user } = useAuth();
  return (
    <CrudPage
      title="Announcement"
      subtitle={user.role === 'admin' ? 'Posting notifies the selected audience (in-app + email)' : 'News from the gym'}
      newLabel="New announcement"
      endpoint="/announcements"
      canWrite={user.role === 'admin'}
      searchable={false}
      columns={[
        { label: 'Date', render: (r) => fmtDate(r.createdAt) },
        { label: 'Title', render: (r) => <b>{r.title}</b> },
        { label: 'Message', render: (r) => r.message },
        { label: 'Audience', render: (r) => <Badge tone="gray">{r.audience}</Badge> },
      ]}
      fields={[
        { name: 'title', label: 'Title', required: true, full: true },
        {
          name: 'audience', label: 'Audience', type: 'select',
          options: [{ value: 'all', label: 'Everyone' }, { value: 'members', label: 'Members only' }, { value: 'trainers', label: 'Trainers only' }],
        },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ]}
    />
  );
}
