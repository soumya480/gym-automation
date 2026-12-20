import CrudPage from '../components/CrudPage';
import { useAuth } from '../auth';
import { Badge, fmtDate, money } from '../components/ui';

export default function Equipment() {
  const { user } = useAuth();
  return (
    <CrudPage
      title="Equipment"
      subtitle="Inventory, condition and service schedule"
      newLabel="Add equipment"
      endpoint="/equipment"
      canWrite={user.role === 'admin'}
      columns={[
        { label: 'Name', render: (r) => <b>{r.name}</b> },
        { label: 'Category', render: (r) => r.category },
        { label: 'Qty', key: 'quantity' },
        { label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
        { label: 'Last service', render: (r) => fmtDate(r.lastServiceDate) },
        {
          label: 'Next service',
          render: (r) => {
            const due = r.nextServiceDate && new Date(r.nextServiceDate) <= new Date(Date.now() + 7 * 86400000);
            return <span style={due ? { color: 'var(--red)', fontWeight: 600 } : undefined}>{fmtDate(r.nextServiceDate)}</span>;
          },
        },
        { label: 'Cost', render: (r) => (r.cost ? money(r.cost) : '—') },
      ]}
      fields={[
        { name: 'name', label: 'Name', required: true },
        {
          name: 'category', label: 'Category', type: 'select',
          options: ['cardio', 'strength', 'free-weights', 'accessories', 'other'].map((v) => ({ value: v, label: v })),
        },
        { name: 'quantity', label: 'Quantity', type: 'number', step: 1, default: 1 },
        {
          name: 'status', label: 'Status', type: 'select',
          options: [{ value: 'working', label: 'Working' }, { value: 'maintenance', label: 'Under maintenance' }, { value: 'out_of_order', label: 'Out of order' }],
        },
        { name: 'purchaseDate', label: 'Purchase date', type: 'date' },
        { name: 'cost', label: 'Cost (₹)', type: 'number' },
        { name: 'lastServiceDate', label: 'Last service', type: 'date' },
        { name: 'nextServiceDate', label: 'Next service due', type: 'date' },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ]}
    />
  );
}
