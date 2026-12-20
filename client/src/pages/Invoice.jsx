import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { Spinner, fmtDate, money } from '../components/ui';

export default function Invoice() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/payments/${id}/invoice`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <div className="invoice"><p className="error-text">{error}</p></div>;
  if (!data) return <Spinner />;

  const { payment: p, gym } = data;
  const plan = p.membership?.plan || p.plan;

  return (
    <>
      <div className="no-print" style={{ textAlign: 'center', marginTop: 16 }}>
        <button className="btn primary" onClick={() => window.print()}>Print / Save as PDF</button>
      </div>
      <div className="invoice">
        <div className="invoice-head">
          <div>
            <h1>{gym.name}</h1>
            <div className="muted">{gym.address}</div>
            <div className="muted">{gym.phone}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2>INVOICE</h2>
            <div className="code">{p.invoiceNo}</div>
            <div className="muted">{fmtDate(p.paidAt)}</div>
            <div><span className={`badge ${p.status === 'paid' ? 'green' : 'amber'}`}>{p.status}</span></div>
          </div>
        </div>

        <div>
          <div className="muted">Billed to</div>
          <b>{p.member.name}</b> <span className="code">({p.member.memberCode})</span>
          <div className="muted">{p.member.email}{p.member.phone && ` · ${p.member.phone}`}</div>
        </div>

        <table>
          <thead><tr><th>Description</th><th>Method</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
          <tbody>
            <tr>
              <td>
                {plan ? `${plan.name} membership (${plan.durationDays} days)` : 'Gym payment'}
                {p.membership && <div className="muted">{fmtDate(p.membership.startDate)} → {fmtDate(p.membership.endDate)}</div>}
                {p.note && <div className="muted">{p.note}</div>}
              </td>
              <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
              <td style={{ textAlign: 'right' }}>{money(p.amount)}</td>
            </tr>
          </tbody>
          <tfoot><tr><th colSpan={2} style={{ textAlign: 'right' }}>Total paid</th><th style={{ textAlign: 'right' }}>{p.status === 'paid' ? money(p.amount) : money(0)}</th></tr></tfoot>
        </table>
        {p.receivedBy && <div className="muted">Received by {p.receivedBy.name}</div>}
        <p className="muted" style={{ marginTop: 24 }}>Thank you for training with us!</p>
      </div>
    </>
  );
}
