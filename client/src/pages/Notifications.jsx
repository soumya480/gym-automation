import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { Empty, PageHeader, Spinner, fmtDateTime, useToast } from '../components/ui';

export default function Notifications() {
  const toast = useToast();
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    api.get('/notifications').then((r) => setData(r.data)).catch((e) => toast(errMsg(e), 'error'));
  }, [toast]);
  useEffect(load, [load]);

  const markAll = async () => {
    await api.put('/notifications/read-all');
    load();
  };
  const markOne = async (n) => {
    if (n.read) return;
    await api.put(`/notifications/${n._id}/read`);
    load();
  };

  if (!data) return <Spinner />;
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${data.unread} unread`}>
        {data.unread > 0 && <button className="btn" onClick={markAll}>Mark all as read</button>}
      </PageHeader>
      <div className="card">
        {data.items.length === 0 && <Empty>You're all caught up.</Empty>}
        {data.items.map((n) => (
          <div key={n._id} className={`notif ${n.read ? '' : 'unread'}`} onClick={() => markOne(n)} style={{ cursor: n.read ? 'default' : 'pointer' }}>
            <div><b>{n.title}</b><div className="muted">{n.message}</div></div>
            <span className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(n.createdAt)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
