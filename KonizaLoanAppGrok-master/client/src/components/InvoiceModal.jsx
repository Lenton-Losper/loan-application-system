import React, { useMemo, useState } from 'react';
import html2pdf from 'html2pdf.js';
import { extractClientInfo, overdueLabel as getOverdueLabel, renderInvoiceHtml } from '../utils/invoiceUtils';
import { apiUrl } from '../config/api';

const InvoiceModal = ({ visible, loan, onClose }) => {
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('info'); // info, success, error
  
  if (!visible || !loan) return null;

  // Compute company display details (prefer live config attached by enrichers)
  const company = loan.companyConfig || {};
  const companyName = company.company_name || 'Your Company';
  const companyAddress = company.address || '';
  const companyEmail = company.email || '';
  const companyPhone = company.phone_number || '';
  const logoUrl = loan.companyLogoUrl || apiUrl('/api/company-config/logo');
  const hasBank = !!(company.bank_name || company.branch_code || company.account_number || company.account_type);

  const openPrintableInvoice = (loan) => {
    try {
  const html = renderInvoiceHtml(loan);
      const w = window.open('', '_blank');
      if (!w) { alert('Popup blocked. Please allow popups for this site to print or download invoices.'); return; }
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => { w.print(); }, 500);
    } catch (err) {
      console.error('Failed to open printable invoice:', err);
      alert('Failed to open printable invoice');
    }
  };

  const downloadInvoiceHtml = (loan) => {
    try {
  const html = renderInvoiceHtml(loan);
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice_loan_${loan.id}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download invoice:', err);
      alert('Failed to download invoice');
    }
  };
  
  const downloadInvoicePdf = (loan) => {
    try {
      // Create a temporary container for the invoice
      const container = document.createElement('div');
  container.innerHTML = renderInvoiceHtml(loan);
      container.style.visibility = 'hidden';
      document.body.appendChild(container);
      
      const element = container.querySelector('.invoice-box');
      
      // Configure PDF options
      const pdfOptions = {
        margin: [10, 10, 10, 10],
        filename: `invoice_loan_${loan.id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      
      // Set a loading message
      setStatusMessage('Generating PDF...');
      setStatusType('info');
      
      // Generate PDF
      html2pdf().from(element).set(pdfOptions).save()
        .then(() => {
          // Clean up
          document.body.removeChild(container);
          setStatusMessage('PDF generated successfully!');
          setStatusType('success');
          
          // Clear message after 3 seconds
          setTimeout(() => {
            setStatusMessage('');
          }, 3000);
        })
        .catch(err => {
          document.body.removeChild(container);
          console.error('Failed to generate PDF:', err);
          setStatusMessage('Failed to generate PDF. Please try again.');
          setStatusType('error');
        });
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      setStatusMessage('Failed to generate PDF. Please try again.');
      setStatusType('error');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white w-full max-w-3xl p-6 rounded-lg shadow-lg overflow-auto max-h-[90vh]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-xl font-bold">Invoice - {`INV-${loan.id}`}</h3>
            <div className="text-sm text-gray-500">Client: {loan.clientName || loan.client_name || loan.first_name || loan.last_name}</div>
            {statusMessage && (
              <div className={`mt-2 text-sm px-3 py-1 rounded ${
                statusType === 'success' ? 'bg-green-100 text-green-800' : 
                statusType === 'error' ? 'bg-red-100 text-red-800' : 
                'bg-blue-100 text-blue-800'
              }`}>
                {statusMessage}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => openPrintableInvoice(loan)} className="px-3 py-1 bg-gray-100 rounded">Print</button>
            <button onClick={() => downloadInvoicePdf(loan)} className="px-3 py-1 bg-green-600 text-white rounded">PDF</button>
            <button onClick={() => downloadInvoiceHtml(loan)} className="px-3 py-1 bg-blue-600 text-white rounded">HTML</button>
            <button onClick={onClose} className="ml-2 text-gray-600">Close</button>
          </div>
        </div>

        <div id="invoice-content" className="prose max-w-none">
              <div className="flex justify-between items-start mb-4">
            <div className="company flex items-center gap-3">
              <img src={logoUrl} alt={companyName} style={{ height: 48 }} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = `${window.location.origin}/company-logo.svg`; }} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{companyName}</div>
                <div style={{ fontSize: 12, color: '#666' }}>{companyAddress}</div>
                <div style={{ fontSize: 12, color: '#666' }}>{companyEmail}{companyPhone ? ` · ${companyPhone}` : ''}</div>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: '#666' }}>Invoice</div>
              <div style={{ fontWeight: 700 }}>{`INV-${loan.id}`}</div>
              <div style={{ fontSize: 12, color: '#666' }}>Date: {new Date().toLocaleDateString()}</div>
              <div style={{ fontSize: 12, color: '#666' }}>Due: {loan.due_date ? new Date(loan.due_date).toLocaleDateString() : '-'}</div>
              {(() => {
                const label = getOverdueLabel(loan.due_date);
                return label ? <div style={{ fontSize: 12, color: '#b91c1c' }}>{label}</div> : null;
              })()}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 14, color: '#666' }}>Bill To</div>
              {/* use the same extraction logic as the printable HTML so values match */}
              {(() => {
                const c = extractClientInfo(loan);
                return (
                  <>
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    {c.email && <div style={{ fontSize: 12, color: '#666' }}>{c.email}</div>}
                    {c.phone && <div style={{ fontSize: 12, color: '#666' }}>Tel: {c.phone}</div>}
                    {c.address && <div style={{ fontSize: 12, color: '#666' }}>{c.address}</div>}
                  </>
                );
              })()}
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #eee' }}>Description</th>
                <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #eee' }}>Amount (N$)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: 8 }}>Principal</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{loan.principal_amount ? `N$${parseFloat(loan.principal_amount).toFixed(2)}` : '-'}</td>
              </tr>
              <tr>
                <td style={{ padding: 8 }}>Interest Rate</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{loan.interest_rate ? `${parseFloat(loan.interest_rate).toFixed(2)}%` : '-'}</td>
              </tr>
              <tr>
                <td style={{ padding: 8 }}>Interest & Fees</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{loan.principal_amount_plus_interest ? `N$${(parseFloat(loan.principal_amount_plus_interest) - parseFloat(loan.principal_amount || 0)).toFixed(2)}` : '-'}</td>
              </tr>
              <tr>
                <td style={{ padding: 8 }}>Overdue Interest</td>
                <td style={{ padding: 8, textAlign: 'right' }}>{loan.penalty_interest ? `N$${parseFloat(loan.penalty_interest).toFixed(2)}` : 'N$0.00'}</td>
              </tr>
              {(() => {
                const label = getOverdueLabel(loan.due_date);
                const value = label ? label.replace('Overdue by ', '') : '';
                return value ? (
                  <tr>
                    <td style={{ padding: 8 }}>Overdue Duration</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{value}</td>
                  </tr>
                ) : null;
              })()}
              <tr>
                <td style={{ padding: 8, fontWeight: 700 }}>Total Due</td>
                <td style={{ padding: 8, textAlign: 'right', fontWeight: 700 }}>{loan.total_due ? `N$${parseFloat(loan.total_due).toFixed(2)}` : loan.principal_amount_plus_interest ? `N$${parseFloat(loan.principal_amount_plus_interest).toFixed(2)}` : '-'}</td>
              </tr>
            </tbody>
          </table>

          <div style={{ marginTop: 8 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Payments / Repayments</div>
            {loan.repayments && loan.repayments.length > 0 ? (
              <table style={{ width: '100%', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: 6, color: '#666' }}>Date</th>
                    <th style={{ textAlign: 'right', padding: 6, color: '#666' }}>Amount (N$)</th>
                  </tr>
                </thead>
                <tbody>
                  {loan.repayments.map((r, i) => (
                    <tr key={i}>
                      <td style={{ padding: 6 }}>{r.date ? new Date(r.date).toLocaleDateString() : (r.payment_date ? new Date(r.payment_date).toLocaleDateString() : '-')}</td>
                      <td style={{ padding: 6, textAlign: 'right' }}>N${parseFloat(r.amount || r.amount_paid).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-sm text-gray-500">No payments recorded.</div>
            )}
          </div>

          <div style={{ marginTop: 16, fontSize: 13, color: '#666' }}>
            <div>Outstanding Amount: <span style={{ fontWeight: 600 }}>{(() => {
              const td = loan.total_due != null ? parseFloat(loan.total_due) : NaN;
              const out = loan.outstanding != null ? parseFloat(loan.outstanding) : NaN;
              if (!isNaN(td) && isFinite(td)) return `N$${td.toFixed(2)}`;
              if (!isNaN(out) && isFinite(out)) return `N$${out.toFixed(2)}`;
              return '-';
            })()}</span></div>
            {hasBank && (
              <div style={{ marginTop: 12, padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, background: '#fafafa' }}>
                <div style={{ fontWeight: 700, marginBottom: 6, color: '#111' }}>Payment Information</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', fontSize: 12, color: '#333' }}>
                  {company.bank_name ? <div><span style={{ color: '#666' }}>Bank Name:</span> {company.bank_name}</div> : null}
                  {company.account_type ? <div><span style={{ color: '#666' }}>Account Type:</span> {company.account_type}</div> : null}
                  {company.branch_code ? <div><span style={{ color: '#666' }}>Branch Code:</span> {company.branch_code}</div> : null}
                  {company.account_number ? <div><span style={{ color: '#666' }}>Account Number:</span> {company.account_number}</div> : null}
                </div>
              </div>
            )}
            <div style={{ marginTop: 8 }}>Please contact {companyName} to arrange payment or discuss queries about this invoice.</div>
          </div>

          {typeof window !== 'undefined' && window.localStorage && window.localStorage.getItem('invoice_debug') === '1' && (
            <div className="mt-4 p-3 bg-gray-50 border border-gray-200 text-xs text-gray-800" style={{ maxHeight: 220, overflow: 'auto' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Debug: Extracted Client Info</div>
              <pre style={{ whiteSpace: 'pre-wrap', marginBottom: 10 }}>{JSON.stringify(extractClientInfo(loan), null, 2)}</pre>
              
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Debug: Full Invoice Object</div>
              <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(loan, null, 2)}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InvoiceModal;
