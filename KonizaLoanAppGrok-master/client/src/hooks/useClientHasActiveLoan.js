import { useEffect, useState } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';

export default function useClientHasActiveLoan(user) {
  const [hasActiveLoan, setHasActiveLoan] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const fetchLoans = async () => {
      try {
        const token = localStorage.getItem('token');
  const res = await axios.get(apiUrl('/api/loans/my-loans'), {
          headers: { Authorization: `Bearer ${token}` },
        });
  // Consider a loan "active" only when its status is not one of the terminal states
  // Terminal states that should NOT block a new application: 'Paid Off', 'Rejected', 'Cancelled'
  const terminal = ['Paid Off', 'Rejected', 'Cancelled'];
  const active = res.data.some(loan => !terminal.includes(loan.status));
        setHasActiveLoan(active);
      } catch (err) {
        setError('Error checking active loans');
        setHasActiveLoan(false);
      } finally {
        setLoading(false);
      }
    };
    fetchLoans();
  }, [user]);

  return { hasActiveLoan, loading, error };
}
