import axios from 'axios';
import { apiUrl } from '../config/api';

// Function to submit loan with contract
export const submitLoanWithContract = async (loanData, clientId, contractUrl, bankStatementFile, payslipFile, clientPhotoFile) => {
  try {
    const token = localStorage.getItem('token');
    const form = new FormData();
    
    // Append loan data - only include client_id when it's a valid number
    const cid = clientId !== undefined && clientId !== null ? parseInt(clientId, 10) : null;
    if (cid && !isNaN(cid)) {
      form.append('client_id', String(cid));
    }
    form.append('principal_amount', loanData.principal_amount);
    form.append('interest_rate', loanData.interest_rate);
    form.append('duration_months', loanData.duration_months);
    form.append('monthly_payment', loanData.monthly_payment);
    form.append('start_date', loanData.start_date);
    form.append('due_date', loanData.due_date);
    form.append('principal_amount_plus_interest', loanData.principal_amount_plus_interest);
  // Optional: only include if provided
  if (contractUrl) form.append('contract_url', contractUrl);
    if (loanData.application_type) {
      form.append('application_type', loanData.application_type);
    }
    // Include loan_reason_id if provided
    if (loanData.loan_reason_id !== undefined && loanData.loan_reason_id !== null) {
      const rid = parseInt(loanData.loan_reason_id, 10);
      if (!isNaN(rid)) {
        form.append('loan_reason_id', String(rid));
      }
    }
    
    // Add files if they exist
    if (bankStatementFile) form.append('bankStatement', bankStatementFile);
    if (payslipFile) form.append('payslip', payslipFile);
    if (clientPhotoFile) form.append('clientPhoto', clientPhotoFile);
    
    // Submit the loan
    const response = await axios.post(
      apiUrl('/api/loans/add-loans'),
      form,
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
    );
    
    return {
      success: true,
      data: response.data,
      message: 'Loan added successfully'
    };
  } catch (error) {
    console.error('Error submitting loan:', error);
    return {
      success: false,
  message: error.response?.data?.error || error.response?.data?.message || 'Failed to submit loan'
    };
  }
};