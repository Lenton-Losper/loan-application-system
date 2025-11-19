import React, { useEffect, useRef, useState } from 'react';
import CameraCapture from '../CameraCapture';
import axios from 'axios';
import { apiUrl } from '../../config/api';

const LoanForm = ({
  loanForm,
  setLoanForm,
  loanFormErrors,
  interestRates,
  deductionDay,
  setDeductionDay,
  bankStatementFile,
  setBankStatementFile,
  payslipFile,
  setPayslipFile,
  clientPhotoFile,
  setClientPhotoFile,
  canAddLoan,
  editMode = false,
  canEditField = () => true,
  showApplicationType = false,
}) => {
  const bankStatementInputRef = useRef();
  const payslipInputRef = useRef();
  const [loanReasons, setLoanReasons] = useState([]);

  // Fetch loan reasons once
  useEffect(() => {
    const fetchReasons = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/loan-reasons'), { headers: { Authorization: `Bearer ${token}` } });
        setLoanReasons(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        setLoanReasons([]);
      }
    };
    fetchReasons();
  }, []);

  // Track if user manually edited dates so auto-calc won't override
  const [manualStartEdited, setManualStartEdited] = useState(false);
  const [manualDueEdited, setManualDueEdited] = useState(false);

  // Update principal + interest and monthly payment calculation
  useEffect(() => {
    const principal = parseFloat(loanForm.principal_amount) || 0;
    const rate = parseFloat(loanForm.interest_rate) || 0;
    const duration = parseInt(loanForm.duration_months) || 0;

    // Calculate principal + interest
    let total = 0;
    if (principal && rate) {
      total = principal + (principal * rate / 100);
    }

    // Calculate monthly payment
    let monthly = '';
    if (total && duration) {
      monthly = (total / duration).toFixed(2);
    }

    setLoanForm(form => ({
      ...form,
      principal_amount_plus_interest: total ? total.toFixed(2) : '',
      monthly_payment: monthly
    }));
  }, [loanForm.principal_amount, loanForm.interest_rate, loanForm.duration_months]);

  // Auto-populate start date and due date based on deduction day and duration
  useEffect(() => {
    if (deductionDay && loanForm.duration_months) {
      const today = new Date();
      const dDay = parseInt(deductionDay);
      const todayDay = today.getDate();
      let targetYear = today.getFullYear();
      let targetMonth = today.getMonth(); // 0-based

      // If the first deduction day for this month has already passed (<= today), start next month; else same month
      if (dDay <= todayDay) {
        targetMonth += 1;
        if (targetMonth > 11) {
          targetMonth = 0;
          targetYear += 1;
        }
      }

      // Clamp day to last day of target month to avoid rollover (e.g., 31st in Feb)
      const lastDayTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const startDay = Math.min(dDay, lastDayTargetMonth);
      const startDate = new Date(targetYear, targetMonth, startDay);
      
      // Calculate due date
      const durationMonths = parseInt(loanForm.duration_months);
      let dueDate = new Date(startDate);

      if (durationMonths === 1) {
        // For 1 month duration, due date is the same as start date
        dueDate = new Date(startDate);
      } else {
        // For multiple months, add (duration - 1) months and clamp day within that month
        dueDate.setMonth(startDate.getMonth() + (durationMonths - 1));
        const lastDayDueMonth = new Date(dueDate.getFullYear(), dueDate.getMonth() + 1, 0).getDate();
        const desiredDay = startDay; // align to start day
        dueDate.setDate(Math.min(desiredDay, lastDayDueMonth));
      }

      // Format dates properly to avoid timezone issues
      const formatDate = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      setLoanForm(form => ({
        ...form,
        // Only set auto values if user hasn't manually edited or values are empty
        start_date: (!manualStartEdited || !form.start_date) ? formatDate(startDate) : form.start_date,
        due_date: (!manualDueEdited || !form.due_date) ? formatDate(dueDate) : form.due_date
      }));
    }
  }, [deductionDay, loanForm.duration_months]);

  return (
    <div className="space-y-8">
      {/* Loan Details Section */}
      <div className="bg-blue-50 rounded-lg shadow p-6">
        <div className="flex items-center mb-6">
          <svg className="w-6 h-6 text-blue-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4" />
            <path d="M6 20v-2a6 6 0 0112 0v2" />
          </svg>
          <h3 className="text-lg font-semibold text-blue-700">Loan Details</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Loan Reason *</label>
            <select
              name="loan_reason_id"
              value={loanForm.loan_reason_id || ''}
              onChange={e => setLoanForm({ ...loanForm, loan_reason_id: e.target.value })}
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              disabled={!canAddLoan}
            >
              <option value="">Select reason</option>
              {loanReasons.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            {loanFormErrors.loan_reason_id && <p className="text-red-500 text-xs mt-1">{loanFormErrors.loan_reason_id}</p>}
          </div>
          {showApplicationType && !editMode && (
            <div>
              <label className="block text-sm font-semibold mb-2 text-gray-700">Application Type *</label>
              <select
                name="application_type"
                value={loanForm.application_type || ''}
                onChange={e => setLoanForm({ ...loanForm, application_type: e.target.value })}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
                disabled={!canAddLoan}
              >
                <option value="">Select type</option>
                <option value="Online">Online</option>
                <option value="Walk-in">Walk-in</option>
              </select>
              {loanFormErrors.application_type && <p className="text-red-500 text-xs mt-1">{loanFormErrors.application_type}</p>}
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Principal Amount *</label>
            <input
              type="number"
              value={loanForm.principal_amount || ''}
              onChange={e => setLoanForm({ ...loanForm, principal_amount: e.target.value })}
              placeholder="Principal Amount"
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              disabled={editMode ? !canEditField('principal_amount') : false}
            />
            {loanFormErrors.principal_amount && <p className="text-red-500 text-xs mt-1">{loanFormErrors.principal_amount}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">
              Interest Rate *{!showApplicationType && ' (Fixed at 30%)'}
            </label>
            {showApplicationType ? (
              <select
                value={loanForm.interest_rate || ''}
                onChange={e => setLoanForm({ ...loanForm, interest_rate: e.target.value })}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
                disabled={editMode ? !canEditField('interest_rate') : false}
              >
                <option value="">Select interest rate</option>
                {interestRates.map(rate => (
                  <option key={rate.id} value={rate.rate}>
                    {rate.rate}% - {rate.description}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value="30.00"
                className="w-full p-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
                required
                disabled={true}
                readOnly
              />
            )}
            {loanFormErrors.interest_rate && <p className="text-red-500 text-xs mt-1">{loanFormErrors.interest_rate}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">
              Duration (months) *{!showApplicationType && ' (Fixed at 1 month)'}
            </label>
            {showApplicationType ? (
              <select
                value={loanForm.duration_months || ''}
                onChange={e => setLoanForm({ ...loanForm, duration_months: e.target.value })}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
                disabled={editMode ? !canEditField('duration_months') : false}
              >
                <option value="">Select duration</option>
                <option value="1">1 Month</option>
                <option value="2">2 Months</option>
                <option value="3">3 Months</option>
                <option value="4">4 Months</option>
                <option value="5">5 Months</option>
              </select>
            ) : (
              <input
                type="text"
                value="1"
                className="w-full p-3 border border-gray-300 rounded-lg bg-gray-100 cursor-not-allowed"
                required
                disabled={true}
                readOnly
              />
            )}
            {loanFormErrors.duration_months && <p className="text-red-500 text-xs mt-1">{loanFormErrors.duration_months}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">First Deduction Day (1-31) *</label>
            <input
              type="number"
              value={deductionDay || ''}
              onChange={e => setDeductionDay(e.target.value)}
              placeholder="Deduction Day"
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              min={1}
              max={31}
              disabled={editMode ? !canEditField('deduction_day') : false}
            />
            {loanFormErrors.deduction_day && <p className="text-red-500 text-xs mt-1">{loanFormErrors.deduction_day}</p>}
          </div>
        </div>
      </div>

      {/* Calculated Values Section */}
      <div className="bg-yellow-50 rounded-lg shadow p-6">
        <div className="flex items-center mb-6">
          <svg className="w-6 h-6 text-yellow-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
          <h3 className="text-lg font-semibold text-yellow-700">Calculated Values</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Principal + Interest</label>
            <div className="flex items-center">
              <span className="font-bold w-40">Total Amount:</span>
              <span className="text-gray-800">
                {loanForm.principal_amount_plus_interest ? `N$${parseFloat(loanForm.principal_amount_plus_interest).toFixed(2)}` : 'N$0.00'}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Monthly Payment</label>
            <div className="flex items-center">
              <span className="font-bold w-40">Monthly Amount:</span>
              <span className="text-gray-800">
                {loanForm.monthly_payment ? `N$${parseFloat(loanForm.monthly_payment).toFixed(2)}` : 'N$0.00'}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Start Date</label>
            <div className="flex items-center gap-3">
              <span className="font-bold w-40">Loan Start:</span>
              <input
                type="date"
                value={loanForm.start_date || ''}
                onChange={e => {
                  const val = e.target.value;
                  setManualStartEdited(true);
                  setLoanForm(form => ({ ...form, start_date: val }));
                }}
                className="p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500"
                disabled={editMode ? !canEditField('start_date') : false}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Due Date</label>
            <div className="flex items-center gap-3">
              <span className="font-bold w-40">Final Payment:</span>
              <input
                type="date"
                value={loanForm.due_date || ''}
                onChange={e => {
                  const val = e.target.value;
                  setManualDueEdited(true);
                  setLoanForm(form => ({ ...form, due_date: val }));
                }}
                className="p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500"
                disabled={editMode ? !canEditField('due_date') : false}
                min={loanForm.start_date || undefined}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700">Status</label>
            <div className="flex items-center">
              <span className="font-bold w-40">Initial Status:</span>
              <span className="px-2 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                Pending
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Documents Section */}
      {!editMode && (
        <div className="mt-10 bg-green-50 rounded-lg shadow p-6">
          <div className="flex items-center mb-6">
            <svg className="w-6 h-6 text-green-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="text-lg font-semibold text-green-700">Required Documents</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold mb-2 text-gray-700">Three Months Bank Statement (PDF, max 10MB) *</label>
              <input
                type="file"
                accept="application/pdf"
                ref={bankStatementInputRef}
                onChange={e => setBankStatementFile(e.target.files[0])}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!canAddLoan}
              />
              {loanFormErrors.bankStatementFile && <p className="text-red-500 text-xs mt-1">{loanFormErrors.bankStatementFile}</p>}
              {bankStatementFile && (
                <div className="mt-2 p-2 bg-white rounded border">
                  <span className="text-sm text-gray-600">Selected: {bankStatementFile.name}</span>
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2 text-gray-700">Latest Payslip (PDF, max 10MB) *</label>
              <input
                type="file"
                accept="application/pdf"
                ref={payslipInputRef}
                onChange={e => setPayslipFile(e.target.files[0])}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!canAddLoan}
              />
              {loanFormErrors.payslipFile && <p className="text-red-500 text-xs mt-1">{loanFormErrors.payslipFile}</p>}
              {payslipFile && (
                <div className="mt-2 p-2 bg-white rounded border">
                  <span className="text-sm text-gray-600">Selected: {payslipFile.name}</span>
                </div>
              )}
            </div>
            {/* Only show Client Photo ID section if setClientPhotoFile is provided (client side application) */}
            {setClientPhotoFile && (
              <div className="col-span-1 md:col-span-2 mt-4">
                <label className="block text-sm font-semibold mb-2 text-gray-700">Client Photo ID *</label>
                <div onClick={(e) => e.preventDefault()}>
                  <CameraCapture 
                    onPhotoCapture={(file, imageUrl) => {
                      setClientPhotoFile(file);
                      // You can store the imageUrl in state if needed for preview
                    }}
                    buttonText="Take ID Photo"
                  />
                </div>
                {loanFormErrors.clientPhotoFile && <p className="text-red-500 text-xs mt-1">{loanFormErrors.clientPhotoFile}</p>}
                {clientPhotoFile && (
                  <div className="mt-2 p-2 bg-white rounded border">
                    <span className="text-sm text-gray-600">Photo captured successfully</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoanForm;