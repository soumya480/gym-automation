import CrudPage from '../components/CrudPage';
import { Badge, money } from '../components/ui';

export default function Plans() {
  return (
    <CrudPage
      title="Plan"
      subtitle="Membership plans members can buy"
      newLabel="Add plan"
      endpoint="/plans"
      columns={[
        { label: 'Name', render: (r) => <b>{r.name}</b> },
        { label: 'Duration', render: (r) => `${r.durationDays} days` },
        { label: 'Price', render: (r) => money(r.price) },
        { label: 'Features', render: (r) => (r.features?.length ? r.features.join(', ') : '—') },
        { label: 'Status', render: (r) => <Badge tone={r.isActive ? 'green' : 'gray'}>{r.isActive ? 'active' : 'hidden'}</Badge> },
      ]}
      fields={[
        { name: 'name', label: 'Plan name', required: true },
        { name: 'durationDays', label: 'Duration (days)', type: 'number', required: true, step: 1 },
        { name: 'price', label: 'Price (₹)', type: 'number', required: true },
        { name: 'isActive', label: 'Available for sale', type: 'checkbox', default: true },
        { name: 'features', label: 'Features', type: 'list', full: true },
        { name: 'description', label: 'Description', type: 'textarea' },
      ]}
    />
  );
}
