import React, { useState, useEffect } from 'react';
import LoanForm from '../components/Forms/LoanForm';
import ContractPreview from '../components/ContractPreview';
import { submitLoanWithContract } from '../utils/LoanAgreementUtils';
import { AuthContext } from '../context/AuthContext';
import useClientHasActiveLoan from '../hooks/useClientHasActiveLoan';
import axios from 'axios';
import { apiUrl } from '../config/api';

const LoanApplication = () => {
  const [loanForm, setLoanForm] = useState({});
  const [loanFormErrors, setLoanFormErrors] = useState({});
  const [loanMessage, setLoanMessage] = useState('');
  const [interestRates, setInterestRates] = useState([]);
  const [deductionDay, setDeductionDay] = useState('');
  const [bankStatementFile, setBankStatementFile] = useState(null);
  const [payslipFile, setPayslipFile] = useState(null);
  const [clientPhotoFile, setClientPhotoFile] = useState(null);
  const [canAddLoan, setCanAddLoan] = useState(true);
  const [showContractModal, setShowContractModal] = useState(false);
  const [isGeneratingContract, setIsGeneratingContract] = useState(false);
  const [contractUrl, setContractUrl] = useState('');
  const [refreshCounter, setRefreshCounter] = useState(0); // Add counter for re-rendering
  // Cache a pending created loan ID to avoid duplicate creation on retry
  const [pendingOnlineLoanId, setPendingOnlineLoanId] = useState(null);
  
  // Reference fields state (persist across modal open/close)
  const [references, setReferences] = useState({
    reference1_name: '',
    reference1_tel: '',
    reference2_name: '',
    reference2_tel: ''
  });
  
  const { user } = React.useContext(AuthContext);
  const { hasActiveLoan, loading: loansLoading, error: loansError } = useClientHasActiveLoan(user);
  
  // State to store manually fetched client profile data
  const [clientProfile, setClientProfile] = useState(null);
  const [clientDataLoading, setClientDataLoading] = useState(false);
  
  // Fetch client profile data directly instead of relying on AuthContext
  const fetchClientProfile = async () => {
    setClientDataLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) return null;
      
  const response = await axios.get(apiUrl('/api/clients/my-profile'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      console.log('Fetched client profile data:', response.data);
      setClientProfile(response.data);
      setRefreshCounter(prev => prev + 1);
      setClientDataLoading(false);
      return response.data;
    } catch (err) {
      console.error('Failed to fetch client profile:', err);
      setClientDataLoading(false);
      return null;
    }
  };
  
  // Refresh user data when showing contract preview
  useEffect(() => {
    if (showContractModal) {
      fetchClientProfile();
    }
  }, [showContractModal]);

  React.useEffect(() => {
    const fetchRates = async () => {
      try {
        const token = localStorage.getItem('token');
  const res = await axios.get(apiUrl('/api/interestrates'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        const activeRates = res.data.filter(r => r.is_active);
        setInterestRates(activeRates);
        
        // If staff/admin, don't set default values - let them choose
        // If regular client, set fixed values
        if (!user?.permissions?.includes('ManageLoans')) {
          setLoanForm(prevForm => ({
            ...prevForm,
            interest_rate: "30.00",
            duration_months: "1"
          }));
        } else if (activeRates.length > 0) {
          // For staff/admin, initialize with first available rate
          setLoanForm(prevForm => ({
            ...prevForm,
            duration_months: "1" // Default duration to 1 month, but they can change it
          }));
        }
      } catch {}
    };
    fetchRates();
  }, [user?.permissions]);

  const validateLoanForm = () => {
    let valid = true;
    const errors = {};
    if (!loanForm.principal_amount || isNaN(loanForm.principal_amount)) {
      errors.principal_amount = 'Principal amount is required and must be a number';
      valid = false;
    }
    if (!loanForm.interest_rate || isNaN(loanForm.interest_rate)) {
      errors.interest_rate = 'Interest rate is required';
      valid = false;
    }
    if (!loanForm.duration_months || isNaN(loanForm.duration_months)) {
      errors.duration_months = 'Duration is required and must be a number';
      valid = false;
    }
    if (!loanForm.monthly_payment || isNaN(loanForm.monthly_payment)) {
      errors.monthly_payment = 'Monthly payment is required and must be a number';
      valid = false;
    }
    if (!loanForm.start_date) {
      errors.start_date = 'Start date is required';
      valid = false;
    }
    if (!loanForm.due_date) {
      errors.due_date = 'Due date is required';
      valid = false;
    }
    if (!bankStatementFile) {
      errors.bankStatementFile = 'Bank statement PDF is required';
      valid = false;
    } else if (bankStatementFile.type !== 'application/pdf' || bankStatementFile.size > 10 * 1024 * 1024) {
      errors.bankStatementFile = 'Bank statement must be a PDF and less than 10MB';
      valid = false;
    }
    if (!payslipFile) {
      errors.payslipFile = 'Payslip PDF is required';
      valid = false;
    } else if (payslipFile.type !== 'application/pdf' || payslipFile.size > 10 * 1024 * 1024) {
      errors.payslipFile = 'Payslip must be a PDF and less than 10MB';
      valid = false;
    }
    if (!clientPhotoFile) {
      errors.clientPhotoFile = 'Client photo is required';
      valid = false;
    }
    setLoanFormErrors(errors);
    return valid;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateLoanForm()) return;
    
    // Set loading state
    setClientDataLoading(true);
    setLoanMessage('Preparing contract preview...');
    
    try {
      // Fetch fresh client data before showing contract
      const freshClientData = await fetchClientProfile();
      
      if (!freshClientData) {
        setLoanMessage('Failed to load client data. Please try again.');
        return;
      }
      
      console.log("Fresh client data for contract:", freshClientData);
      
      // Increment counter to force re-render with fresh data
      setRefreshCounter(prev => prev + 1);
      setLoanMessage('');
      setShowContractModal(true);
    } catch (err) {
      console.error('Error preparing contract preview:', err);
      setLoanMessage('Error preparing contract preview. Please try again.');
    } finally {
      setClientDataLoading(false);
    }
  };

  return (
    <div className="w-full min-h-screen p-2 sm:p-4 bg-gray-50">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Loan Application
      </h1>
      {loanMessage && (
        <div className="mb-2 p-3 rounded border flex items-center justify-between bg-blue-50 text-blue-800 border-blue-200">
          <span>{loanMessage}</span>
          <button
            onClick={() => setLoanMessage('')}
            className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
            aria-label="Close"
            title="Close"
          >
            &times;
          </button>
        </div>
      )}
      {loansLoading ? (
        <div className="p-4 text-blue-700">Checking loan status...</div>
      ) : hasActiveLoan ? (
        <div className="p-4 bg-yellow-100 text-yellow-800 rounded-lg border border-yellow-300 font-semibold">
          You already have an active loan. You cannot apply for a new loan until your current loan is paid off.
        </div>
      ) : loansError ? (
        <div className="p-4 bg-red-100 text-red-700 rounded-lg border border-red-300 font-semibold">
          {loansError}
        </div>
      ) : !showContractModal ? (
        <form onSubmit={handleSubmit}>
          <LoanForm
            loanForm={loanForm}
            setLoanForm={setLoanForm}
            loanFormErrors={loanFormErrors}
            interestRates={interestRates}
            deductionDay={deductionDay}
            setDeductionDay={setDeductionDay}
            bankStatementFile={bankStatementFile}
            setBankStatementFile={setBankStatementFile}
            payslipFile={payslipFile}
            setPayslipFile={setPayslipFile}
            clientPhotoFile={clientPhotoFile}
            setClientPhotoFile={setClientPhotoFile}
            canAddLoan={canAddLoan}
            showApplicationType={user?.permissions?.includes('ManageLoans')} // Enable editable fields for staff/admin
          />
          <div className="flex justify-end gap-4 pt-6 border-t mt-6">
            <button
              type="submit"
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={!canAddLoan}
            >
              Submit Loan Application
            </button>
          </div>
        </form>
      ) : clientDataLoading ? (
        <div className="p-6 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-3"></div>
          <p className="text-gray-700">Loading client information...</p>
        </div>
      ) : (
        <ContractPreview
          key={refreshCounter} // Add key to force re-rendering
          loanData={loanForm}
          clientData={{
            // Use clientProfile data if available, fall back to user context
            // Personal info
            id: clientProfile?.personal_info?.id || user?.personal_info?.id,
            first_name: clientProfile?.personal_info?.first_name || user?.personal_info?.first_name,
            middle_name: clientProfile?.personal_info?.middle_name || user?.personal_info?.middle_name,
            last_name: clientProfile?.personal_info?.last_name || user?.personal_info?.last_name,
            id_passport_no: clientProfile?.personal_info?.id_passport_no || user?.personal_info?.id_passport_no,
            email: clientProfile?.personal_info?.email || user?.personal_info?.email,
            phone_number: clientProfile?.personal_info?.phone_number || user?.personal_info?.phone_number,
            postal_address: clientProfile?.personal_info?.postal_address || user?.personal_info?.postal_address,
            residential_address: clientProfile?.personal_info?.residential_address || user?.personal_info?.residential_address,
            marital_status: clientProfile?.personal_info?.marital_status || user?.personal_info?.marital_status,
            gender: clientProfile?.personal_info?.gender || user?.personal_info?.gender,
            // Occupation info
            occupation: clientProfile?.occupation_info?.occupation || user?.occupation_info?.occupation,
            employer_name: clientProfile?.occupation_info?.employer_name || user?.occupation_info?.employer_name,
            employer_phone: clientProfile?.occupation_info?.employer_phone || user?.occupation_info?.employer_phone,
            employer_address: clientProfile?.occupation_info?.employer_address || user?.occupation_info?.employer_address,
            payslip_number: clientProfile?.occupation_info?.payslip_number || user?.occupation_info?.payslip_number,
            // Bank info
            bank_name: clientProfile?.bank_info?.bank_name || user?.bank_info?.bank_name,
            account_number: clientProfile?.bank_info?.account_number || user?.bank_info?.account_number,
            branch_code: clientProfile?.bank_info?.branch_code || user?.bank_info?.branch_code,
            account_type: clientProfile?.bank_info?.account_type || user?.bank_info?.account_type
          }}
          references={references}
          setReferences={setReferences}
          onEdit={() => setShowContractModal(false)}
          onGenerate={async (clientDataWithSignature) => {
            // New flow: create loan first, then submit client signatures for staff review
            setIsGeneratingContract(true);
            try {
              const clientIdToUse = clientProfile?.personal_info?.id || user?.personal_info?.id;
              // Reuse existing pending loan ID if present to avoid duplicate creation
              let loanId = pendingOnlineLoanId;
              if (!loanId) {
                const loanResult = await submitLoanWithContract(
                  { ...loanForm, application_type: 'Online' },
                  clientIdToUse,
                  undefined,
                  bankStatementFile,
                  payslipFile,
                  clientPhotoFile
                );
                if (!loanResult.success || !loanResult.data?.loan?.id) {
                  setLoanMessage(loanResult.message || 'Failed to submit loan');
                  setIsGeneratingContract(false);
                  return;
                }
                loanId = loanResult.data.loan.id;
                setPendingOnlineLoanId(loanId);
              }

              const token = localStorage.getItem('token');
              await axios.post(
                apiUrl(`/api/loans/${loanId}/client-sign`),
                {
                  references: {
                    reference1_name: clientDataWithSignature.reference1_name,
                    reference1_tel: clientDataWithSignature.reference1_tel,
                    reference2_name: clientDataWithSignature.reference2_name,
                    reference2_tel: clientDataWithSignature.reference2_tel,
                  },
                  signatureLocations: clientDataWithSignature.signatureLocations,
                  signature: clientDataWithSignature.signature,
                  initials: clientDataWithSignature.initials,
                  witness1Signature: clientDataWithSignature.witness1Signature,
                  witness1Initials: clientDataWithSignature.initials?.witness1Initials,
                },
                { headers: { Authorization: `Bearer ${token}` } }
              );

              setLoanMessage('Loan submitted. Contract queued for staff signature.');
              setShowContractModal(false);
              setLoanForm({});
              setLoanFormErrors({});
              setBankStatementFile(null);
              setPayslipFile(null);
              setClientPhotoFile(null);
              setDeductionDay('');
              setContractUrl('');
              setReferences({ reference1_name: '', reference1_tel: '', reference2_name: '', reference2_tel: '' });
              setPendingOnlineLoanId(null);
            } catch (err) {
              setLoanMessage(err.response?.data?.error || err.response?.data?.message || 'Failed to submit signatures');
            }
            setIsGeneratingContract(false);
          }}
          loading={isGeneratingContract}
        />
      )}
    </div>
  );
};

export default LoanApplication;
