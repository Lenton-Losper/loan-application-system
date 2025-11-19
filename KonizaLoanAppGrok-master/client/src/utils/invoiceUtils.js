import axios from 'axios';
import { apiUrl } from '../config/api';

// Cache company configuration to avoid repeated fetches while browsing
let __companyConfigCache = null;
let __companyConfigFetchedAt = 0;

export const getCompanyConfigCached = async (force = false) => {
  try {
    if (!force && __companyConfigCache && (Date.now() - __companyConfigFetchedAt) < 5 * 60 * 1000) {
      return __companyConfigCache;
    }
    const res = await axios.get(apiUrl('/api/company-config'));
    __companyConfigCache = res.data || null;
    __companyConfigFetchedAt = Date.now();
    return __companyConfigCache;
  } catch (e) {
    return null;
  }
};

export const overdueLabel = (dueDate) => {
  if (!dueDate) return '';
  const due = new Date(dueDate);
  const now = new Date();
  if (isNaN(due.getTime()) || now <= due) return '';
  let months = (now.getFullYear() - due.getFullYear()) * 12 + (now.getMonth() - due.getMonth());
  if (now.getDate() < due.getDate()) months -= 1; // full calendar months only
  if (months <= 0) {
    const days = Math.floor((now.getTime() - due.getTime()) / 86400000);
    if (days > 0) return `Overdue by ${days} day${days > 1 ? 's' : ''}`;
    return '';
  }
  if (months < 12) return `Overdue by ${months} month${months > 1 ? 's' : ''}`;
  const years = Math.floor(months / 12);
  return `Overdue by ${years} year${years > 1 ? 's' : ''}`;
};

export const extractClientInfo = (loan) => {
  if (!loan) return { name: 'Client', email: '', phone: '', address: '' };
  const directName = loan.clientName || loan.client_name || `${loan.first_name || ''} ${loan.last_name || ''}`.trim();
  const directEmail = loan.client_email || loan.email || '';
  const directPhone = loan.client_phone || loan.phone_number || loan.mobile || '';
  const directAddress = loan.client_address || loan.postal_address || loan.residential_address || '';
  if (directName && directEmail && directPhone && directAddress) {
    return { name: directName, email: directEmail, phone: directPhone, address: directAddress };
  }
  const client = loan.client || loan.client_profile || loan.client_personal_info || loan.client_personal || {};
  const personalInfo = client.personal_info || client.client_personal_info || {};
  const contactInfo = client.contact_info || client.contact || {};
  const name = directName || client.full_name || client.name || `${client.first_name || ''} ${client.last_name || ''}`.trim() || `${personalInfo.first_name || ''} ${personalInfo.last_name || ''}`.trim() || 'Client';
  const email = directEmail || client.email || personalInfo.email || contactInfo.email || '';
  const phone = directPhone || client.phone_number || client.mobile || personalInfo.phone_number || personalInfo.mobile || contactInfo.phone || contactInfo.phone_number || '';
  const address = directAddress || client.postal_address || client.residential_address || client.address || personalInfo.postal_address || personalInfo.residential_address || personalInfo.address || contactInfo.address || '';
  return { name, email, phone, address };
};

export const enrichLoanForInvoice = async (loan) => {
  try {
    let enriched = { ...loan };
    const token = localStorage.getItem('token');
    // Populate client info from my-profile
    try {
      const profileRes = await axios.get(apiUrl('/api/clients/my-profile'), { headers: { Authorization: `Bearer ${token}` } });
      const profile = profileRes.data || {};
      const personalInfo = profile.personal_info || {};
      const contactInfo = profile.contact_info || {};
      enriched.client = profile;
      if (!enriched.clientName && !enriched.client_name) {
        const first = personalInfo.first_name || '';
        const last = personalInfo.last_name || '';
        enriched.clientName = (first && last) ? `${first} ${last}`.trim() : (personalInfo.full_name || '').trim();
      }
      enriched.client_email = personalInfo.email || contactInfo.email || profile.email || '';
      enriched.client_phone = personalInfo.phone_number || personalInfo.mobile || contactInfo.phone_number || profile.phone_number || '';
      enriched.client_address = personalInfo.residential_address || personalInfo.postal_address || contactInfo.address || profile.address || '';
    } catch {}

    // Load company configuration (name, address, contact, bank) and attach to invoice
    try {
      const cfg = await getCompanyConfigCached();
      if (cfg) {
        enriched.companyConfig = cfg;
        // Expose a stable logo URL (no auth required); add a short cache-buster to reduce stale cache after updates
        const bust = cfg.updated_at ? new Date(cfg.updated_at).getTime() : Date.now();
        enriched.companyLogoUrl = `${apiUrl('/api/company-config/logo')}?v=${bust}`;
      }
    } catch {}

    // Prefer penalty/total from latest generated invoice
    try {
      const invRes = await axios.get(apiUrl(`/api/loans/${loan.id}/invoices`), { headers: { Authorization: `Bearer ${token}` } });
      if (Array.isArray(invRes.data) && invRes.data.length) {
        enriched.invoices = invRes.data;
        const latest = invRes.data[0];
        if (latest && latest.overdue_interest != null) {
          const invPenalty = typeof latest.overdue_interest === 'number' ? latest.overdue_interest : parseFloat(latest.overdue_interest);
          if (!Number.isNaN(invPenalty)) {
            enriched.penalty_interest = invPenalty;
            const baseTotal = parseFloat(enriched.principal_amount_plus_interest || 0) || 0;
            const totalPaid = (enriched.repayments || []).reduce((s, r) => s + (parseFloat(r.amount_paid || r.amount || 0) || 0), 0);
            enriched.total_due = Number((baseTotal + invPenalty - totalPaid).toFixed(2));
          }
        }
      }
    } catch {}

    return enriched;
  } catch {
    return loan;
  }
};

export const renderInvoiceHtml = (loan) => {
  // Prefer DB-backed logo via API; fall back to static public assets if not available
  const dynamicLogo = loan && loan.companyLogoUrl ? loan.companyLogoUrl : apiUrl('/api/company-config/logo');
  const origin = typeof window !== 'undefined' ? (window.location.origin || '') : '';
  const fallbackLogoPng = `${origin}/company-logo.svg`;
  const fallbackLogoSvg = `${origin}/company-logo.svg`;
  const invoiceDate = new Date().toLocaleDateString();
  const dueDate = loan.due_date ? new Date(loan.due_date).toLocaleDateString() : '-';
  const overdue = overdueLabel(loan.due_date);
  const client = extractClientInfo(loan);
  const invoiceNumber = `INV-${loan.id}`;
  const principal = loan.principal_amount ? parseFloat(loan.principal_amount).toFixed(2) : '0.00';
  const interestRate = loan.interest_rate ? parseFloat(loan.interest_rate).toFixed(2) : '0.00';
  const interestFees = loan.principal_amount_plus_interest && loan.principal_amount
    ? (parseFloat(loan.principal_amount_plus_interest) - parseFloat(loan.principal_amount || 0)).toFixed(2)
    : '0.00';
  const penalty = loan.penalty_interest ? parseFloat(loan.penalty_interest).toFixed(2) : '0.00';
  const totalDue = loan.total_due ? parseFloat(loan.total_due).toFixed(2) : (loan.principal_amount_plus_interest ? parseFloat(loan.principal_amount_plus_interest).toFixed(2) : '0.00');
  const paymentsRows = (loan.repayments || []).map(r => {
    const date = r.date ? new Date(r.date).toLocaleDateString() : (r.payment_date ? new Date(r.payment_date).toLocaleDateString() : '-');
    const amount = parseFloat(r.amount || r.amount_paid || 0).toFixed(2);
    return `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${date}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">N$${amount}</td></tr>`;
  }).join('');

  // Company details (name, address, email, phone) from config; safe fallbacks remain
  const company = loan && loan.companyConfig ? loan.companyConfig : {};
  const companyName = company.company_name || 'Your Company';
  const companyAddress = company.address || '';
  const companyEmail = company.email || '';
  const companyPhone = company.phone_number || '';
  const bankName = company.bank_name || '';
  const branchCode = company.branch_code || '';
  const accountNumber = company.account_number || '';
  const accountType = company.account_type || '';
  const hasBank = !!(bankName || branchCode || accountNumber || accountType);

  return `<!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Invoice ${invoiceNumber}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        body{font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial; color:#111; padding:24px}
        .invoice-box{max-width:800px;margin:0 auto;border:1px solid #eee;padding:24px}
        .company{display:flex;align-items:center;gap:12px}
        .company img{height:48px}
        .heading{margin-top:12px;margin-bottom:18px}
        table{width:100%;border-collapse:collapse}
        th{background:#f8fafc;padding:8px;border-bottom:1px solid #eee;text-align:left}
        td{padding:8px;border-bottom:1px solid #eee}
        .text-right{text-align:right}
        .total{font-weight:700}
        @media print{ body{padding:0} .invoice-box{border:none;padding:0} }
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="company">
          <picture>
            <img src="${dynamicLogo}" onerror="this.onerror=null;this.src='${fallbackLogoPng}';" alt="${companyName}" />
          </picture>
          <div>
            <div style="font-size:18px;font-weight:700">${companyName}</div>
            <div style="font-size:12px;color:#666">${companyAddress}</div>
            <div style="font-size:12px;color:#666">${companyEmail}${companyPhone ? ' · ' + companyPhone : ''}</div>
          </div>
        </div>

        <div class="heading">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-size:14px;color:#666">Bill To</div>
              <div style="font-weight:600">${client.name}</div>
              ${client.email ? `<div style="font-size:12px;color:#666">${client.email}</div>` : ''}
              ${client.phone ? `<div style="font-size:12px;color:#666">Tel: ${client.phone}</div>` : ''}
              ${client.address ? `<div style="font-size:12px;color:#666">${client.address}</div>` : ''}
            </div>
            <div style="text-align:right">
              <div style="font-size:12px;color:#666">Invoice</div>
              <div style="font-weight:700">${invoiceNumber}</div>
              <div style="font-size:12px;color:#666">Date: ${invoiceDate}</div>
              <div style="font-size:12px;color:#666">Due: ${dueDate}</div>
              ${overdue ? `<div style="font-size:12px;color:#b91c1c">${overdue}</div>` : ''}
            </div>
          </div>
        </div>

        <table style="margin-bottom:16px">
          <thead>
            <tr>
              <th style="text-align:left">Description</th>
              <th style="text-align:right">Amount (N$)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="py-2 text-sm">Principal</td>
              <td class="text-right">N$${principal}</td>
            </tr>
            <tr>
              <td class="py-2 text-sm">Interest Rate</td>
              <td class="text-right">${interestRate}%</td>
            </tr>
            <tr>
              <td class="py-2 text-sm">Interest & Fees</td>
              <td class="text-right">N$${interestFees}</td>
            </tr>
            <tr>
              <td class="py-2 text-sm">Overdue Interest</td>
              <td class="text-right">N$${penalty}</td>
            </tr>
            ${overdue ? `<tr><td class="py-2 text-sm">Overdue Duration</td><td class="text-right">${overdue.replace('Overdue by ', '')}</td></tr>` : ''}
            <tr>
              <td class="total">Total Due</td>
              <td class="text-right total">N$${totalDue}</td>
            </tr>
          </tbody>
        </table>

        <div style="margin-top:8px">
          <div style="font-weight:600;margin-bottom:6px">Payments / Repayments</div>
          ${paymentsRows ? `<table>${paymentsRows}</table>` : '<div style="color:#666;font-size:13px">No payments recorded.</div>'}
        </div>

        <div style="margin-top:16px;font-size:13px;color:#666">
          <div>Outstanding Amount: <span style="font-weight:600">${(() => {
            const td = loan.total_due != null ? parseFloat(loan.total_due) : NaN;
            const out = loan.outstanding != null ? parseFloat(loan.outstanding) : NaN;
            if (!isNaN(td) && isFinite(td)) return `N$${td.toFixed(2)}`;
            if (!isNaN(out) && isFinite(out)) return `N$${out.toFixed(2)}`;
            return '-';
          })()}</span></div>
          ${hasBank ? `
          <div style="margin-top:12px;padding:12px;border:1px solid #e5e7eb;border-radius:6px;background:#fafafa">
            <div style="font-weight:700;margin-bottom:6px;color:#111">Payment Information</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-size:12px;color:#333">
              ${bankName ? `<div><span style='color:#666'>Bank Name:</span> ${bankName}</div>` : ''}
              ${accountType ? `<div><span style='color:#666'>Account Type:</span> ${accountType}</div>` : ''}
              ${branchCode ? `<div><span style='color:#666'>Branch Code:</span> ${branchCode}</div>` : ''}
              ${accountNumber ? `<div><span style='color:#666'>Account Number:</span> ${accountNumber}</div>` : ''}
            </div>
          </div>
          ` : ''}
          <div style="margin-top:8px">Please contact ${companyName} to arrange payment or discuss queries about this invoice.</div>
        </div>
      </div>
    </body>
    </html>`;
};
