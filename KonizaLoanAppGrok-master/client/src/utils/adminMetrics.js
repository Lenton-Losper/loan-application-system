export const toCurrency = (n) => {
  const num = Number(n || 0);
  return `N$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export function usersMetrics(users = []) {
  const total = users.length;
  const active = users.filter(u => u.is_active).length;
  const inactive = total - active;
  const byRole = users.reduce((acc, u) => {
    const key = u.role_name || 'Unknown';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  return { total, active, inactive, byRole };
}

export function loansMetrics(loans = []) {
  const now = new Date();
  const counts = loans.reduce((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});
  const approvalsPending = counts['Awaiting Approval'] || 0;
  const excluded = new Set(['Rejected', 'Awaiting Approval', 'Awaiting Staff', 'Pending', 'Cancelled']);
  const outstandingAmount = loans.reduce((sum, l) => {
    if (excluded.has(l.status)) return sum;
    const base = l.total_due ?? l.outstanding ?? 0;
    const num = Number(base);
    return sum + (!isNaN(num) && num > 0 ? num : 0);
  }, 0);
  const overdueCount = loans.filter(l => {
    if (!l.due_date) return false;
    const due = new Date(l.due_date);
    const base = Number(l.total_due ?? l.outstanding ?? 0);
    return !isNaN(due.getTime()) && now > due && base > 0 && !['Paid Off','Rejected','Cancelled'].includes(l.status);
  }).length;
  const todaysRepayments = loans.reduce((sum, loan) => {
    if (!Array.isArray(loan.repayments)) return sum;
    return sum + loan.repayments.reduce((s, r) => {
      const d = new Date(r.date || r.payment_date);
      const amt = Number(r.amount ?? r.amount_paid ?? 0);
      if (!isNaN(d.getTime()) && !isNaN(amt)) {
        if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
          return s + amt;
        }
      }
      return s;
    }, 0);
  }, 0);
  return { approvalsPending, outstandingAmount, overdueCount, todaysRepayments, counts };
}

// New: simple counts for roles, interest rates, clients, and audits
export function rolesMetrics(roles = []) {
  const total = roles.length;
  const active = roles.filter(r => r.is_active).length;
  const inactive = total - active;
  return { total, active, inactive };
}

export function ratesMetrics(rates = []) {
  const total = rates.length;
  const active = rates.filter(r => r.is_active).length;
  const inactive = total - active;
  return { total, active, inactive };
}

export function clientsMetrics(clients = []) {
  const total = clients.length;
  const active = clients.filter(c => c?.personal_info?.is_active).length;
  const inactive = total - active;
  return { total, active, inactive };
}

export function auditsMetrics(audits = []) {
  const total = audits.length;
  const now = new Date();
  const today = audits.filter(a => {
    const d = a.created_at ? new Date(a.created_at) : null;
    if (!d || isNaN(d.getTime())) return false;
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }).length;
  const uniqueUsers = new Set(audits.map(a => a.user_id)).size;
  return { total, today, uniqueUsers };
}
