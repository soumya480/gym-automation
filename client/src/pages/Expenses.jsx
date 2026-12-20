import CrudPage from '../components/CrudPage';
import { fmtDate, money } from '../components/ui';

export default function Expenses() {
  return (
    <CrudPage
      title="Expense"
      subtitle="Track rent, salaries, utilities and more"
      newLabel="Add expense"
      endpoint="/expenses"
      columns={[
        { label: 'Date', render: (r) => fmtDate(r.date) },
        { label: 'Title', render: (r) => <b>{r.title}</b> },
        { label: 'Category', key: 'category' },
        { label: 'Amount', render: (r) => money(r.amount) },
        { label: 'Note', render: (r) => r.note || '—' },
      ]}
      fields={[
        { name: 'title', label: 'Title', required: true },
        {
          name: 'category', label: 'Category', type: 'select',
          options: ['rent', 'salary', 'utilities', 'equipment', 'maintenance', 'marketing', 'other'].map((v) => ({ value: v, label: v })),
        },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
        { name: 'date', label: 'Date', type: 'date', default: new Date().toISOString().slice(0, 10) },
        { name: 'note', label: 'Note', type: 'textarea' },
      ]}
    />
  );
}
