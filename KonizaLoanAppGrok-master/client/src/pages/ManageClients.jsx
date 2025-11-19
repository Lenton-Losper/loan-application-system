import React, { useEffect, useState, useRef, useContext } from 'react';
import axios from 'axios';
import { apiUrl } from '../config/api';
import PersonalInfoForm from '../components/Forms/PersonalInfoForm';
import OccupationInfoForm from '../components/Forms/OccupationInfoForm';
import BankInfoForm from '../components/Forms/BankInfoForm';
import LoanForm from '../components/Forms/LoanForm';
import ClientLoanHistory from '../components/ClientLoanHistory';
import AccordionSection from '../components/UI/AccordionSection';
import Stepper from '../components/UI/Stepper';
import SignaturePad from '../components/SignaturePad';
import ContractPreview from '../components/ContractPreview';
import ResponsiveTable from '../components/ResponsiveTable';
import Button from '../components/UI/Button';
import { submitLoanWithContract } from '../utils/LoanAgreementUtils';
import KpiCard from '../components/Admin/KpiCard';
import { clientsMetrics } from '../utils/adminMetrics';
import { exportToCsv } from '../utils/adminExport';
import { AuthContext } from '../context/AuthContext';

const PAGE_SIZE = 10;

const AddIcon = ({ onClick, label }) => (
  <Button
    type="button"
    onClick={onClick}
    variant="primary"
    size="sm"
    className="ml-2 flex items-center gap-1"
    title={label}
    icon={
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <path d="M12 4v16m8-8H4" />
      </svg>
    }
  >
    {label}
  </Button>
);

const ManageClients = () => {
  const { user } = useContext(AuthContext);
  const hasPerm = (p) => Array.isArray(user?.permissions) && user.permissions.includes(p);
  const canManageClients = hasPerm('ManageClients') || hasPerm('ManageConfig');
  const canManageLoans = hasPerm('ManageLoans') || hasPerm('EditLoan') || hasPerm('ApproveLoans') || hasPerm('EnterRepayment');
  const [clients, setClients] = useState([]);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [formData, setFormData] = useState({});
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [idFile, setIdFile] = useState(null);
  const [porFile, setPorFile] = useState(null);
  const [idFileUrl, setIdFileUrl] = useState('');
  const [showOccupationDropdown, setShowOccupationDropdown] = useState(false);
  const [showBankDropdown, setShowBankDropdown] = useState(false);
  const [occupationForm, setOccupationForm] = useState({});
  const [bankForm, setBankForm] = useState({});
  const [occupationFormErrors, setOccupationFormErrors] = useState({});
  const [bankFormErrors, setBankFormErrors] = useState({});
  const [modalMessage, setModalMessage] = useState('');
  const [openAccordion, setOpenAccordion] = useState('');
  const [openDetailsAccordion, setOpenDetailsAccordion] = useState('');
  const [loadingSection, setLoadingSection] = useState('');
  const [sectionMessages, setSectionMessages] = useState({});
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [detailsClient, setDetailsClient] = useState(null);
  const [addStep, setAddStep] = useState(0);
  const idFileInputRef = useRef();
  const [isLoadingClients, setIsLoadingClients] = useState(true);

  // Loan modal state
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [loanForm, setLoanForm] = useState({});
  const [loanFormErrors, setLoanFormErrors] = useState({});
  const [loanMessage, setLoanMessage] = useState('');
  const [loanClient, setLoanClient] = useState(null);
  const [canAddLoan, setCanAddLoan] = useState(true);
  const [loanStatusMessage, setLoanStatusMessage] = useState('');
  const [loanBannerMessage, setLoanBannerMessage] = useState('');
  const [interestRates, setInterestRates] = useState([]);
  const [bankStatementFile, setBankStatementFile] = useState(null);
  const [payslipFile, setPayslipFile] = useState(null);
  // Note: clientPhotoFile is not needed for admin/staff loan applications
  const bankStatementInputRef = useRef();
  const payslipInputRef = useRef();

  // Client loans state
  const [clientLoans, setClientLoans] = useState([]);
  const [loadingLoans, setLoadingLoans] = useState(false);

  // Deduction day state
  const [deductionDay, setDeductionDay] = useState('');
  
  // Contract related states - simplified
  const [showContractModal, setShowContractModal] = useState(false);
  const [isGeneratingContract, setIsGeneratingContract] = useState(false);
  const [contractUrl, setContractUrl] = useState('');
  
  // Action dropdown state
  const [showActions, setShowActions] = useState({}); // { clientId: { open: boolean, position: { top, left } } }
  const actionsPopupRef = useRef(null);

  // Fetch interest rates on mount
  useEffect(() => {
    const fetchRates = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(apiUrl('/api/interestrates'), {
          headers: { Authorization: `Bearer ${token}` }
        });
        setInterestRates(res.data.filter(r => r.is_active));
      } catch {}
    };
    fetchRates();
  }, []);

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    setIsLoadingClients(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(apiUrl('/api/clients'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      // Server now returns loanStatusMessage; no extra per-client HTTP calls
      const clientsData = (res.data || []).map(client => ({ ...client, showActions: false }));
      setClients(clientsData);
      setError(null);
    } catch (err) {
      setError('Failed to fetch clients');
    } finally {
      setIsLoadingClients(false);
    }
  };

  const validatePersonalSection = () => {
    let valid = true;
    const errors = {};
    
    // Validate required text fields
    [
      ['email', 'Email'],
      ['first_name', 'First name'],
      ['last_name', 'Last name'],
      ['id_passport_no', 'ID/Passport No'],
      ['phone_number', 'Phone Number'],
      ['postal_address', 'Postal Address'],
      ['marital_status', 'Marital Status'],
      ['gender', 'Gender'],
    ].forEach(([field, label]) => {
      if (!formData[field] || !formData[field].trim()) {
        errors[field] = `${label} is required`;
        valid = false;
      }
    });
    
    // File validation logic - split into distinct cases
    if (!selectedClient) {
      // CASE 1: New client - file is required
      if (!idFile) {
        errors.idFile = 'ID/Passport PDF is required';
        valid = false;
      } else if (idFile.type !== 'application/pdf') {
        errors.idFile = 'ID/Passport file must be a PDF';
        valid = false;
      }
      // Proof Of Residence is mandatory for new client (PDF or image)
      if (!porFile) {
        errors.porFile = 'Proof Of Residence is required';
        valid = false;
      } else {
        const okType = porFile.type === 'application/pdf' || porFile.type?.startsWith('image/');
        if (!okType) {
          errors.porFile = 'Proof Of Residence must be a PDF or an image';
          valid = false;
        }
      }
    } else {
      // CASE 2: Existing client - file is optional
      // Only validate if a new file was actually selected
      if (idFile && idFile.type !== 'application/pdf') {
        errors.idFile = 'ID/Passport file must be a PDF';
        valid = false;
      }
      // If no new file is selected, it's valid (keep existing file)
    }
    
    setFormErrors(errors);
    return valid;
  };

  const validateOccupationSection = () => {
    let valid = true;
    const errors = {};
    [
      ['occupation', 'Occupation'],
      ['employer_name', 'Employer Name'],
      ['employer_phone', 'Employer Phone'],
      ['employer_address', 'Employer Address'],
      ['payslip_number', 'Payslip Number'],
    ].forEach(([field, label]) => {
      if (!formData[field] || !formData[field].trim()) {
        errors[field] = `${label} is required`;
        valid = false;
      }
    });
    setFormErrors(errors);
    return valid;
  };

  const validateBankSection = () => {
    let valid = true;
    const errors = {};
    [
      ['bank_name', 'Bank Name'],
      ['branch_code', 'Branch Code'],
      ['account_number', 'Account Number'],
      ['account_type', 'Account Type'],
    ].forEach(([field, label]) => {
      if (!formData[field] || !formData[field].trim()) {
        errors[field] = `${label} is required`;
        valid = false;
      }
    });
    setFormErrors(errors);
    return valid;
  };

  const handleUpdatePersonal = async () => {
    // Force clear any file errors BEFORE validation runs
    setFormErrors(prevErrors => ({ ...prevErrors, idFile: null }));
    
    // Run validation
    if (!validatePersonalSection()) return;
    
    setLoadingSection('personal');
    setSectionMessages({});
    
    try {
      const token = localStorage.getItem('token');
      
      // Use a different approach based on whether a new file is selected
      if (idFile || porFile) {
        // If a new file is selected, use FormData for multipart/form-data
        const formDataObj = new FormData();
        
        // Add all personal information fields
        Object.entries({
          first_name: formData.first_name || '',
          middle_name: formData.middle_name || '',
          last_name: formData.last_name || '',
          gender: formData.gender || '',
          id_passport_no: formData.id_passport_no || '',
          postal_address: formData.postal_address || '',
          erf_no: formData.erf_no || '',
          street_name: formData.street_name || '',
          suburb: formData.suburb || '',
          city: formData.city || '',
          country: formData.country || '',
          residential_address: formData.residential_address || '',
          phone_number: formData.phone_number || '',
          marital_status: formData.marital_status || '',
          email: formData.email || ''
        }).forEach(([key, value]) => {
          formDataObj.append(key, value);
        });
        
  // Add the files if provided
  if (idFile) formDataObj.append('identificationFile', idFile);
  if (porFile) formDataObj.append('proofOfResidenceFile', porFile);
        
        const response = await axios.put(
          apiUrl(`/api/clients/${selectedClient.personal_info.id}/update-id`),
          formDataObj,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data'
            }
          }
        );
        
        setSectionMessages({ personal: response.data.message || 'Personal info and file updated successfully' });
        
        // Reset file input
  setIdFile(null);
  setPorFile(null);
        if (idFileInputRef.current) idFileInputRef.current.value = '';
        
      } else {
        // No new file selected - use regular JSON for personal info only
        const response = await axios.put(
          apiUrl(`/api/clients/${selectedClient.personal_info.id}`),
          {
            first_name: formData.first_name || '',
            middle_name: formData.middle_name || '',
            last_name: formData.last_name || '',
            gender: formData.gender || '',
            id_passport_no: formData.id_passport_no || '',
            postal_address: formData.postal_address || '',
            erf_no: formData.erf_no || '',
            street_name: formData.street_name || '',
            suburb: formData.suburb || '',
            city: formData.city || '',
            country: formData.country || '',
            residential_address: formData.residential_address || '',
            phone_number: formData.phone_number || '',
            marital_status: formData.marital_status || '',
            email: formData.email || ''
          },
          {
            headers: { 
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        );
        
        setSectionMessages({ personal: response.data.message || 'Personal info updated successfully' });
      }
      
      // Refresh client data
      fetchClients();
      
    } catch (err) {
      console.error('Update error:', err);
      
      // Better error handling to capture more detailed error messages
      let errorMessage = 'Failed to update personal info';
      
      if (err.response) {
        // The server responded with an error status
        errorMessage = err.response.data?.error || err.response.data?.message || errorMessage;
        console.log('Error response:', err.response.data);
      } else if (err.request) {
        // The request was made but no response was received
        errorMessage = 'No response from server. Please check your connection.';
      } else {
        // Something happened in setting up the request
        errorMessage = err.message || errorMessage;
      }
      
      setSectionMessages({ personal: errorMessage });
    }
    
    setLoadingSection('');
  };

  const handleUpdateOccupation = async () => {
    if (!validateOccupationSection()) return;
    setLoadingSection('occupation');
    setSectionMessages({});
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        apiUrl(`/api/clients/${selectedClient.personal_info.id}/occupation`),
        {
          occupation: formData.occupation,
          employer_name: formData.employer_name,
          employer_phone: formData.employer_phone,
          employer_address: formData.employer_address,
          payslip_number: formData.payslip_number,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSectionMessages({ occupation: 'Occupation info updated successfully' });
      fetchClients();
    } catch (err) {
      setSectionMessages({ occupation: 'Failed to update occupation info' });
    }
    setLoadingSection('');
  };

  const handleUpdateBank = async () => {
    if (!validateBankSection()) return;
    setLoadingSection('bank');
    setSectionMessages({});
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        apiUrl(`/api/clients/${selectedClient.personal_info.id}/bank`),
        {
          bank_name: formData.bank_name,
          branch_code: formData.branch_code,
          account_number: formData.account_number,
          account_type: formData.account_type,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSectionMessages({ bank: 'Bank info updated successfully' });
      fetchClients();
    } catch (err) {
      setSectionMessages({ bank: 'Failed to update bank info' });
    }
    setLoadingSection('');
  };

  const handleAddClient = async () => {
    if (!validatePersonalSection() || !validateOccupationSection() || !validateBankSection()) return;
    try {
      const token = localStorage.getItem('token');
      const form = new FormData();
      Object.entries(formData).forEach(([key, value]) => form.append(key, value));
      if (idFile) form.append('identificationFile', idFile);
      if (porFile) form.append('proofOfResidenceFile', porFile);
      await axios.post(apiUrl('/api/clients'), form, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      setShowModal(false);
      setFormData({});
      setFormErrors({});
      setIdFile(null);
      setPorFile(null);
      setMessage('Client added successfully');
      fetchClients();
    } catch (err) {
      setMessage('Failed to add client');
    }
  };

  const handleAddOccupation = async (e) => {
    e.preventDefault();
    if (!selectedClient) return;
    let valid = true;
    const errors = {};
    [
      ['occupation', 'Occupation'],
      ['employer_name', 'Employer Name'],
      ['employer_phone', 'Employer Phone'],
      ['employer_address', 'Employer Address'],
      ['payslip_number', 'Payslip Number'],
    ].forEach(([field, label]) => {
      if (!occupationForm[field] || !occupationForm[field].trim()) {
        errors[field] = `${label} is required`;
        valid = false;
      }
    });
    setOccupationFormErrors(errors);
    if (!valid) return;
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        apiUrl(`/api/clients/${selectedClient.personal_info.id}/occupation`),
        occupationForm,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setModalMessage('New occupation info added and old deactivated.');
      setShowOccupationDropdown(false);
      setOccupationForm({});
      fetchClients();
    } catch (err) {
      setModalMessage('Failed to add new occupation info');
    }
  };

  const handleAddBank = async (e) => {
    e.preventDefault();
    if (!selectedClient) return;
    let valid = true;
    const errors = {};
    [
      ['bank_name', 'Bank Name'],
      ['branch_code', 'Branch Code'],
      ['account_number', 'Account Number'],
      ['account_type', 'Account Type'],
    ].forEach(([field, label]) => {
      if (!bankForm[field] || !bankForm[field].trim()) {
        errors[field] = `${label} is required`;
        valid = false;
      }
    });
    setBankFormErrors(errors);
    if (!valid) return;
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        apiUrl(`/api/clients/${selectedClient.personal_info.id}/bank`),
        bankForm,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setModalMessage('New bank info added and old deactivated.');
      setShowBankDropdown(false);
      setBankForm({});
      fetchClients();
    } catch (err) {
      setModalMessage('Failed to add new bank info');
    }
  };

  const handleDeactivateClient = async (clientId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/clients/${clientId}/deactivate`), {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessage('Client deactivated successfully');
      setConfirmAction(null);
      fetchClients();
    } catch (err) {
      setMessage('Failed to deactivate client');
    }
  };

  const handleActivateClient = async (clientId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.put(apiUrl(`/api/clients/${clientId}/activate`), {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMessage('Client activated successfully');
      setConfirmAction(null);
      fetchClients();
    } catch (err) {
      setMessage('Failed to activate client');
    }
  };

  const requestClientAction = (clientId, action, name) => {
    setConfirmAction({ clientId, action, name });
  };

  const openModal = (client = null) => {
    setSelectedClient(client);
    setFormData(
      client
        ? {
            email: client.personal_info.email || '',
            first_name: client.personal_info.first_name || '',
            middle_name: client.personal_info.middle_name || '',
            last_name: client.personal_info.last_name || '',
            gender: client.personal_info.gender || '',
            id_passport_no: client.personal_info.id_passport_no || '',
            postal_address: client.personal_info.postal_address || '',
            erf_no: client.personal_info.erf_no || '',
            street_name: client.personal_info.street_name || '',
            suburb: client.personal_info.suburb || '',
            city: client.personal_info.city || '',
            country: client.personal_info.country || '',
            residential_address: client.personal_info.residential_address || '',
            phone_number: client.personal_info.phone_number || '',
            marital_status: client.personal_info.marital_status || '',
            occupation: client.occupation_info.occupation || '',
            employer_name: client.occupation_info.employer_name || '',
            employer_phone: client.occupation_info.employer_phone || '',
            employer_address: client.occupation_info.employer_address || '',
            payslip_number: client.occupation_info.payslip_number || '',
            bank_name: client.bank_info.bank_name || '',
            branch_code: client.bank_info.branch_code || '',
            account_number: client.bank_info.account_number || '',
            account_type: client.bank_info.account_type || '',
          }
        : {}
    );
    setMessage('');
    setFormErrors({});
    setIdFile(null);
  setPorFile(null);
    setIdFileUrl('');
    setShowOccupationDropdown(false);
    setShowBankDropdown(false);
    setOccupationForm({});
    setBankForm({});
    setOccupationFormErrors({});
    setBankFormErrors({});
    setModalMessage('');
    setOpenAccordion('');
    setLoadingSection('');
    setSectionMessages({});
    setAddStep(0);
    if (idFileInputRef.current) idFileInputRef.current.value = '';
    if (client && client.documents) {
      const idDoc = client.documents.find(d => d.document_type === 'Identification');
      if (idDoc) setIdFileUrl(idDoc.file_path);
    }
    setShowModal(true);
  };

  // Fetch client loans when opening details modal
  const openDetailsModal = (client) => {
    setDetailsClient(client);
    setOpenDetailsAccordion('');
    setClientLoans([]);
    setShowDetailsModal(true);
    fetchClientLoans(client.personal_info.id);
  };

  const fetchClientLoans = async (clientId) => {
    setLoadingLoans(true);
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(apiUrl(`/api/clients/${clientId}/loans`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      setClientLoans(response.data || []);
    } catch (err) {
      console.error('Error fetching client loans:', err);
      setClientLoans([]);
    }
    setLoadingLoans(false);
  };

  // Action dropdown handlers
  const handleShowActions = (clientId, event) => {
    event.preventDefault();
    event.stopPropagation();
    
    // Get button position
    const buttonRect = event.currentTarget.getBoundingClientRect();
    
    // Update state with position info
    setShowActions(prev => {
      // Close any open menus first
      const allClosed = Object.fromEntries(Object.keys(prev).map(id => [id, { open: false, position: null }]));
      
      // Check if this menu is currently open
      const isCurrentlyOpen = prev[clientId]?.open || false;
      
      // If it's currently open, close it. If closed, open it.
      if (isCurrentlyOpen) {
        return allClosed;
      } else {
        return {
          ...allClosed,
          [clientId]: {
            open: true,
            position: {
              top: buttonRect.bottom + window.scrollY + 5, // Add small gap
              left: buttonRect.left + window.scrollX,
              maxWidth: buttonRect.width,
            }
          }
        };
      }
    });
  };

  const handleCloseActions = () => {
    setShowActions(prev => {
      const allClosed = {};
      Object.keys(prev).forEach(id => {
        allClosed[id] = { open: false, position: null };
      });
      return allClosed;
    });
  };
  
  // New functions to handle both closing dropdown and opening modals
  const handleViewDetails = (client) => {
    handleCloseActions();
    openDetailsModal(client);
  };
  
  const handleEditClient = (client) => {
    handleCloseActions();
    openModal(client);
  };
  
  const handleAddLoanForClient = (client) => {
    handleCloseActions();
    openLoanModal(client);
  };
  
  // Add click outside handler to close action dropdowns
  useEffect(() => {
    function handleClickOutside(event) {
      // Check if the click is on an action button (should not close the dropdown)
      const isActionButton = event.target.closest('button')?.textContent?.includes('Actions');
      
      // Check if the click is inside any action menu
      const isInsideActionMenu = event.target.closest('[id^="actions-menu-"]');
      
      // Only close if we're not clicking on action button or inside menu
      if (!isActionButton && !isInsideActionMenu) {
        setShowActions(prev => {
          const allClosed = {};
          Object.keys(prev).forEach(id => {
            allClosed[id] = { open: false, position: null };
          });
          return allClosed;
        });
      }
    }
    
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside); // For mobile
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);
  
  // Handle loan addition
  const validateLoanForm = () => {
    let valid = true;
    const errors = {};
    if (!loanForm.loan_reason_id) {
      errors.loan_reason_id = 'Loan reason is required';
      valid = false;
    }
    if (!loanForm.application_type || !['Online', 'Walk-in'].includes(loanForm.application_type)) {
      errors.application_type = 'Application type is required';
      valid = false;
    }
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
    setLoanFormErrors(errors);
    return valid;
  };

  const handleAddLoan = async () => {
    if (!validateLoanForm()) return;
    // For Online applications: create loan now; client will review & sign
    if (loanForm.application_type === 'Online') {
      try {
        const token = localStorage.getItem('token');
        const form = new FormData();
        form.append('client_id', loanClient.personal_info.id);
        form.append('principal_amount', loanForm.principal_amount);
        form.append('interest_rate', loanForm.interest_rate);
        form.append('duration_months', loanForm.duration_months);
        form.append('monthly_payment', loanForm.monthly_payment);
        form.append('start_date', loanForm.start_date);
        form.append('due_date', loanForm.due_date);
        form.append('principal_amount_plus_interest', loanForm.principal_amount_plus_interest);
        form.append('application_type', loanForm.application_type);
  if (loanForm.loan_reason_id) form.append('loan_reason_id', loanForm.loan_reason_id);
        if (bankStatementFile) form.append('bankStatement', bankStatementFile);
        if (payslipFile) form.append('payslip', payslipFile);
        await axios.post(apiUrl('/api/loans/add-loans'), form, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
        });
        setShowLoanModal(false);
        setLoanForm({});
        setLoanFormErrors({});
        setLoanClient(null);
        setBankStatementFile(null);
        setPayslipFile(null);
        setDeductionDay('');
        setMessage('Loan created. Client must review and sign the contract online.');
        fetchClients();
      } catch (err) {
        setLoanMessage(err.response?.data?.error || err.response?.data?.message || 'Failed to create loan');
      }
      return;
    }
    // Walk-in applications: proceed to in-person contract review/signing
    setShowContractModal(true);
    setShowLoanModal(false);
  };

  // Modified function to handle contract generation with signature from ContractPreview
  const handleGenerateContract = async (clientDataWithSignature) => {
    // New walk-in flow: create loan, then submit client signatures; PDF will be generated on approval and saved to DB only
    if (!clientDataWithSignature.signature) {
      setLoanMessage('Signature is required');
      return;
    }
    setIsGeneratingContract(true);
    try {
      // Cache loan ID on first successful creation to avoid duplicates on retry
      if (!window.__walkInPendingLoanId) {
        const loanResult = await submitLoanWithContract(
          { ...loanForm, application_type: 'Walk-in' },
          loanClient.personal_info.id,
          undefined,
          bankStatementFile,
          payslipFile
        );
        if (!loanResult.success || !loanResult.data?.loan?.id) {
          setLoanMessage(loanResult.message || 'Failed to submit loan');
          setIsGeneratingContract(false);
          return;
        }
        window.__walkInPendingLoanId = loanResult.data.loan.id;
      }
      const loanId = window.__walkInPendingLoanId;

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
          lenderSignature: clientDataWithSignature.lenderSignature,
          witness2Signature: clientDataWithSignature.witness2Signature
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setShowContractModal(false);
      setLoanForm({});
      setLoanFormErrors({});
      setLoanClient(null);
      setBankStatementFile(null);
      setPayslipFile(null);
      setDeductionDay('');
      setContractUrl('');
  setMessage('Loan created and client signatures saved. Status set to Awaiting Approval. Contract will be generated upon approval.');
      fetchClients();
      // Clear cached ID after success
      window.__walkInPendingLoanId = null;
    } catch (err) {
      setLoanMessage(err.response?.data?.error || 'Failed to submit signatures');
    }
    setIsGeneratingContract(false);
  };

  // Function to go back to loan form
  const handleBackToLoanForm = () => {
    setShowContractModal(false);
    setShowLoanModal(true);
  };

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const getMessageClass = () => {
    if (message.includes('Failed') || message.includes('duplicate') || message.includes('already exists')) {
      return 'bg-red-100 text-red-700';
    } else if (message.includes('successfully') || message.includes('added')) {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  const getModalMessageClass = () => {
    if (modalMessage.includes('Failed') || modalMessage.includes('duplicate') || modalMessage.includes('already exists')) {
      return 'bg-red-100 text-red-700';
    } else if (modalMessage.includes('successfully') || modalMessage.includes('added')) {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  const filteredClients = clients.filter(client =>
    (client.personal_info.first_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.personal_info.last_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.personal_info.middle_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.personal_info.id_passport_no?.toLowerCase().includes(searchTerm.toLowerCase()))
  );
  
  const totalPages = Math.ceil(filteredClients.length / PAGE_SIZE);
  const paginatedClients = filteredClients.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const stepperSteps = [
    { key: 'personal', label: 'Personal Info' },
    { key: 'occupation', label: 'Occupation Info' },
    { key: 'bank', label: 'Bank Info' },
  ];

  // Render accordion sections using the new components
  const renderAccordionSections = (readOnly = false, detailsData = null) => {
    const data = detailsData || formData;
    const client = detailsData ? detailsClient : selectedClient;
    const idDoc = detailsData
      ? (client.documents && client.documents.find(d => d.document_type === 'Identification'))
      : (selectedClient && selectedClient.documents && selectedClient.documents.find(d => d.document_type === 'Identification'));
    const idFileUrlToShow = detailsData ? idDoc?.file_path : idFileUrl;
    const idDocId = idDoc?.id;
    const idDocName = idDoc?.file_path;
    const porDoc = detailsData
      ? (client.documents && client.documents.find(d => d.document_type === 'Proof Of Residence'))
      : (selectedClient && selectedClient.documents && selectedClient.documents.find(d => d.document_type === 'Proof Of Residence'));
    const porDocId = porDoc?.id;
    const porDocName = porDoc?.file_path;
    
    return (
      <div className="space-y-8">
        {/* Personal Information Section */}
        <AccordionSection
          title="Personal Information"
          iconType="personal"
          isOpen={detailsData ? openDetailsAccordion === 'personal' : openAccordion === 'personal'}
          onToggle={() => detailsData
            ? setOpenDetailsAccordion(openDetailsAccordion === 'personal' ? '' : 'personal')
            : setOpenAccordion(openAccordion === 'personal' ? '' : 'personal')}
          onSave={selectedClient && !readOnly ? handleUpdatePersonal : null}
          saveLabel={selectedClient && !readOnly ? 'Save Personal Info' : null}
          loading={loadingSection === 'personal'}
          message={sectionMessages.personal}
          messageType={sectionMessages.personal && sectionMessages.personal.includes('success') ? 'success' : 'error'}
          readOnly={readOnly}
        >
          <PersonalInfoForm
            formData={data}
            setFormData={!readOnly ? setFormData : () => {}}
            formErrors={formErrors}
            idFile={idFile}
            setIdFile={!readOnly ? setIdFile : () => {}}
            idFileUrl={idFileUrlToShow}
            idDocId={idDocId}
            idDocName={idDocName}
            porFile={!readOnly ? porFile : undefined}
            setPorFile={!readOnly ? setPorFile : undefined}
            porDocId={porDocId}
            porDocName={porDocName}
            readOnly={readOnly}
            isNewClient={!selectedClient}
          />
        </AccordionSection>

        {/* Loan History Section - Only show in details view */}
        {detailsData && (
          <AccordionSection
            title="Loan History"
            iconType="bank"
            isOpen={openDetailsAccordion === 'loans'}
            onToggle={() => setOpenDetailsAccordion(openDetailsAccordion === 'loans' ? '' : 'loans')}
            readOnly={true}
          >
            <ClientLoanHistory
              clientLoans={clientLoans}
              loadingLoans={loadingLoans}
            />
          </AccordionSection>
        )}

        {/* Occupation Information Section */}
        <AccordionSection
          title="Occupation Information"
          iconType="occupation"
          isOpen={detailsData ? openDetailsAccordion === 'occupation' : openAccordion === 'occupation'}
          onToggle={() => detailsData
            ? setOpenDetailsAccordion(openDetailsAccordion === 'occupation' ? '' : 'occupation')
            : setOpenAccordion(openAccordion === 'occupation' ? '' : 'occupation')}
          onSave={selectedClient && !readOnly ? handleUpdateOccupation : null}
          saveLabel={selectedClient && !readOnly ? 'Save Occupation Info' : null}
          loading={loadingSection === 'occupation'}
          message={sectionMessages.occupation}
          messageType={sectionMessages.occupation && sectionMessages.occupation.includes('success') ? 'success' : 'error'}
          readOnly={readOnly}
        >
          <OccupationInfoForm
            formData={data}
            setFormData={!readOnly ? setFormData : () => {}}
            formErrors={formErrors}
            readOnly={readOnly}
          />
        </AccordionSection>

        {/* Bank Information Section */}
        <AccordionSection
          title="Bank Information"
          iconType="bank"
          isOpen={detailsData ? openDetailsAccordion === 'bank' : openAccordion === 'bank'}
          onToggle={() => detailsData
            ? setOpenDetailsAccordion(openDetailsAccordion === 'bank' ? '' : 'bank')
            : setOpenAccordion(openAccordion === 'bank' ? '' : 'bank')}
          onSave={selectedClient && !readOnly ? handleUpdateBank : null}
          saveLabel={selectedClient && !readOnly ? 'Save Bank Info' : null}
          loading={loadingSection === 'bank'}
          message={sectionMessages.bank}
          messageType={sectionMessages.bank && sectionMessages.bank.includes('success') ? 'success' : 'error'}
          readOnly={readOnly}
        >
          <BankInfoForm
            formData={data}
            setFormData={!readOnly ? setFormData : () => {}}
            formErrors={formErrors}
            readOnly={readOnly}
          />
        </AccordionSection>
      </div>
    );
  };

  // Render stepper form for adding new clients
  const renderStepperForm = () => (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={e => {
        e.preventDefault();
        if (addStep === 0 && validatePersonalSection()) setAddStep(1);
        else if (addStep === 1 && validateOccupationSection()) setAddStep(2);
        else if (addStep === 2 && validateBankSection()) handleAddClient();
      }}
    >
      <Stepper steps={stepperSteps} currentStep={addStep} setCurrentStep={step => setAddStep(step)} />
      
      {addStep === 0 && (
        <PersonalInfoForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
          idFile={idFile}
          setIdFile={setIdFile}
          porFile={porFile}
          setPorFile={setPorFile}
          isNewClient={true}
        />
      )}

      {addStep === 1 && (
        <OccupationInfoForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
        />
      )}

      {addStep === 2 && (
        <BankInfoForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
        />
      )}

      <div className="flex justify-end gap-4 pt-6 border-t">
        {addStep > 0 && (
          <button
            type="button"
            onClick={() => setAddStep(addStep - 1)}
            className="px-6 py-3 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 transition duration-200 font-semibold"
          >
            Back
          </button>
        )}
        {addStep < 2 ? (
          <button
            type="submit"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold"
          >
            Next
          </button>
        ) : (
          <button
            type="submit"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold"
          >
            Add Client
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowModal(false)}
          className="px-6 py-3 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 transition duration-200 font-semibold"
        >
          Cancel
        </button>
      </div>
    </form>
  );

  // Function to open loan modal
  const openLoanModal = async (client) => {
    // Ensure no stale pending loan ID is carried over from a previous attempt
    window.__walkInPendingLoanId = null;
    // Check client has no non-finalized loans before opening modal
    try {
      const token = localStorage.getItem('token');
      const loansRes = await axios.get(
        apiUrl(`/api/clients/${client.personal_info.id}/loans`),
        { headers: { Authorization: `Bearer ${token}` } }
      );
  const clientLoans = loansRes.data || [];
  // Treat Cancelled as terminal state so it doesn't block adding a new loan
  const terminalStatuses = ['Paid Off', 'Rejected', 'Cancelled'];
  const hasNonFinal = clientLoans.some(l => !terminalStatuses.includes(l.status));
      if (!hasNonFinal) {
        // Can add loan
        setLoanClient(client);
        setLoanForm({});
        setLoanFormErrors({});
        setLoanMessage('');
        setLoanStatusMessage('');
        setCanAddLoan(true);
        setLoanBannerMessage('');
        setDeductionDay('');
        setBankStatementFile(null);
        setPayslipFile(null);
        if (bankStatementInputRef.current) bankStatementInputRef.current.value = '';
        if (payslipInputRef.current) payslipInputRef.current.value = '';
        setShowLoanModal(true);
      } else {
        setMessage('Client has loans that are not Paid Off or Rejected.');
      }
    } catch (err) {
      setMessage('Failed to check loan status.');
    }
  };

  // Define table columns and actions for the ResponsiveTable
  const tableColumns = [
    {
      field: 'customer_id',
      header: 'Customer ID',
      formatter: (value) => <span className="font-mono text-gray-800">{value}</span>
    },
    {
      field: 'fullName',
      header: 'Full Name',
      formatter: (value) => <span className="font-medium">{value}</span>
    },
    {
      field: 'id_passport_no',
      header: 'ID/Passport No'
    },
    {
      field: 'phone_number',
      header: 'Phone'
    },
    {
      field: 'gender',
      header: 'Gender'
    },
    {
      field: 'marital_status',
      header: 'Marital Status'
    },
    {
      field: 'is_active',
      header: 'Active',
      formatter: (value) => (
        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
          value ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
        }`}>
          {value ? 'Yes' : 'No'}
        </span>
      )
    },
    {
      field: 'actions',
      header: 'Actions',
      formatter: (_, row) => renderActions(row)
    }
  ];

  // Format data for the ResponsiveTable
  const tableData = paginatedClients.map(client => ({
    id: client.personal_info.id,
    customer_id: client.personal_info.id,
    fullName: [
      client.personal_info.first_name,
      client.personal_info.middle_name,
      client.personal_info.last_name
    ].filter(name => name).join(' '),
    id_passport_no: client.personal_info.id_passport_no,
    phone_number: client.personal_info.phone_number,
    gender: client.personal_info.gender,
    marital_status: client.personal_info.marital_status,
    is_active: client.personal_info.is_active,
    // Store the entire client object for actions
    clientData: client
  }));

  // Custom action column rendering
  const renderActions = (row) => {
    const actionState = showActions[row.id] || { open: false, position: null };
    
    return (
      <div className="relative">
        <Button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            handleShowActions(row.id, e);
          }}
          variant="action"
          size="sm"
          className={`${actionState.open ? 'bg-blue-100 text-blue-700' : ''}`}
        >
          Actions <span className={`text-xs ml-1 transition-transform duration-200 ${actionState.open ? 'rotate-180' : ''}`}>▼</span>
        </Button>
        {actionState.open && actionState.position && (
          <div
            id={`actions-menu-${row.id}`}
            className="fixed z-50 w-40 bg-white border border-gray-200 rounded-md shadow-lg py-1"
            style={{
              top: `${actionState.position.top}px`,
              left: `${actionState.position.left}px`,
            }}
            onClick={(e) => e.stopPropagation()} // Prevent event bubbling
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleViewDetails(row.clientData);
              }}
              className="block w-full text-left px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-sm transition-colors duration-150"
            >
              👁️ View Details
            </button>
            {canManageClients && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  handleEditClient(row.clientData);
                }}
                className="block w-full text-left px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-sm transition-colors duration-150"
              >
                ✏️ Edit Client
              </button>
            )}
            {row.is_active && canManageLoans && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  handleAddLoanForClient(row.clientData);
                }}
                className={`block w-full text-left px-4 py-2 hover:bg-blue-50 text-sm transition-colors duration-150 ${
                  row.clientData.loanStatusMessage ? 'text-red-600 hover:text-red-700' : 'text-blue-600 hover:text-blue-700'
                }`}
              >
                💳 Add Loan
              </button>
            )}
            {canManageClients && (
              row.is_active ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleCloseActions();
                    requestClientAction(row.id, 'deactivate', row.fullName);
                  }}
                  className="block w-full text-left px-4 py-2 hover:bg-red-50 text-red-600 hover:text-red-700 text-sm transition-colors duration-150 border-t border-gray-100"
                >
                  🚫 Deactivate
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleCloseActions();
                    requestClientAction(row.id, 'activate', row.fullName);
                  }}
                  className="block w-full text-left px-4 py-2 hover:bg-green-50 text-green-600 hover:text-green-700 text-sm transition-colors duration-150 border-t border-gray-100"
                >
                  ✅ Activate
                </button>
              )
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-full min-h-screen">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-800 mb-2 sm:mb-4 border-b-2 border-blue-200 pb-1 sm:pb-2">
        Client Management Dashboard
      </h1>
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-3 mb-2">
        {(() => { const m = clientsMetrics(clients); const withLoans = clients.filter(c => Array.isArray(c.loans) ? c.loans.length>0 : !!c.loanStatusMessage).length; return (
          <>
            <KpiCard label="Total Clients" value={m.total} color="gray" />
            <KpiCard label="Active Clients" value={m.active} color="green" />
            <KpiCard label="Inactive Clients" value={m.inactive} color={m.inactive>0?'amber':'green'} />
            <KpiCard label="Clients With Loans" value={withLoans} color="blue" />
          </>
        ); })()}
      </div>
      {error && <div className="p-2 rounded-lg mb-2 bg-red-100 text-red-700">{error}</div>}
      {message && (
        <div className={`p-2 rounded-lg mb-2 flex items-center justify-between ${getMessageClass()}`}>
          <span>{message}</span>
          <button
            onClick={() => setMessage('')}
            className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
            aria-label="Close"
            title="Close"
          >
            ×
          </button>
        </div>
      )}
      {confirmAction && (
        <div className="flex items-center justify-between bg-yellow-100 text-yellow-800 p-2 rounded mb-4 shadow">
          <span>
            Are you sure you want to <strong>{confirmAction.action}</strong> client <strong>{confirmAction.name}</strong>?
          </span>
          <div className="flex gap-2">
            {confirmAction.action === 'deactivate' ? (
              <Button
                onClick={() => handleDeactivateClient(confirmAction.clientId)}
                variant="danger"
                size="sm"
              >
                Confirm
              </Button>
            ) : (
              <Button
                onClick={() => handleActivateClient(confirmAction.clientId)}
                variant="success"
                size="sm"
              >
                Confirm
              </Button>
            )}
            <Button
              onClick={() => setConfirmAction(null)}
              variant="secondary"
              size="sm"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      <div className="mb-2 flex flex-col sm:flex-row justify-between items-center gap-2">
        <input
          type="text"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder="Search clients..."
          className="p-2 border border-gray-300 rounded-lg w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {canManageClients && (
            <Button 
              onClick={() => openModal()}
              variant="primary"
              size="sm"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path d="M12 4v16m8-8H4" />
                </svg>
              }
            >
              Add Client
            </Button>
          )}
          {canManageClients && (
            <Button
              onClick={() => exportToCsv('clients.csv', filteredClients.map(c=>({
                ID: c.personal_info.id,
                Name: [c.personal_info.first_name,c.personal_info.middle_name,c.personal_info.last_name].filter(Boolean).join(' '),
                ID_Passport: c.personal_info.id_passport_no,
                Phone: c.personal_info.phone_number,
                Active: c.personal_info.is_active?'Yes':'No'
              })))}
              variant="secondary"
              size="sm"
            >
              Export CSV
            </Button>
          )}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-2 py-1 rounded-l-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="First"
            >
              «
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Previous"
            >
              ‹
            </button>
            <span className="px-3 py-1 border border-gray-300 bg-blue-50 rounded text-blue-700 font-semibold">
              Page {currentPage} of {totalPages || 1}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Next"
            >
              ›
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages || totalPages === 0}
              className="px-2 py-1 rounded-r-lg border border-gray-300 bg-white hover:bg-blue-100 transition disabled:opacity-50"
              title="Last"
            >
              »
            </button>
          </div>
        </div>
      </div>
      {/* Desktop Table (hidden on mobile) */}
      <div className="hidden md:block p-2 rounded-lg bg-white shadow-md">
        <ResponsiveTable 
          data={tableData}
          columns={tableColumns}
          keyField="id"
          isLoading={isLoadingClients}
          emptyMessage="No clients found."
          onRowClick={(row) => openDetailsModal(row.clientData)}
          headerClassName="bg-gray-50"
          rowClassName={(row, index) => index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
        />
      </div>

      {/* Mobile Cards (visible on mobile only) */}
      <div className="md:hidden space-y-2">
        {isLoadingClients ? (
          <div className="p-3 bg-white rounded shadow text-gray-600">Loading clients…</div>
        ) : paginatedClients.length === 0 ? (
          <div className="p-3 bg-white rounded shadow text-gray-600">No clients found.</div>
        ) : (
          paginatedClients.map((client) => {
            const fullName = [
              client.personal_info.first_name,
              client.personal_info.middle_name,
              client.personal_info.last_name
            ].filter(Boolean).join(' ');
            const active = !!client.personal_info.is_active;
            const actionState = showActions[client.personal_info.id] || { open: false, position: null };
            return (
              <div
                key={client.personal_info.id}
                className={`bg-white rounded shadow p-3 border-l-4 ${active ? 'border-green-500' : 'border-gray-400'}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-gray-500">Customer ID</div>
                    <div className="font-mono text-sm text-gray-800">{client.personal_info.id}</div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-sm font-semibold text-gray-900">{fullName}</div>
                  <div className="text-xs text-gray-600">ID: {client.personal_info.id_passport_no || '—'}</div>
                  <div className="text-xs text-gray-600">Phone: {client.personal_info.phone_number || '—'}</div>
                </div>
                <div className="mt-3">
                  <div className="relative">
                    <Button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        handleShowActions(client.personal_info.id, e);
                      }}
                      variant="action"
                      size="sm"
                      className={`${actionState.open ? 'bg-blue-100 text-blue-700' : ''}`}
                    >
                      Actions <span className={`text-xs ml-1 transition-transform duration-200 ${actionState.open ? 'rotate-180' : ''}`}>▼</span>
                    </Button>
                    {actionState.open && actionState.position && (
                      <div
                        id={`actions-menu-${client.personal_info.id}`}
                        className="fixed z-50 w-44 bg-white border border-gray-200 rounded-md shadow-lg py-1"
                        style={{ top: `${actionState.position.top}px`, left: `${actionState.position.left}px` }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); openDetailsModal(client); }}
                          className="block w-full text-left px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-sm"
                        >
                          👁️ View Details
                        </button>
                        {canManageClients && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); openModal(client); }}
                            className="block w-full text-left px-4 py-2 hover:bg-blue-50 hover:text-blue-700 text-sm"
                          >
                            ✏️ Edit Client
                          </button>
                        )}
                        {active && canManageLoans && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); openLoanModal(client); }}
                            className="block w-full text-left px-4 py-2 hover:bg-blue-50 text-blue-700 text-sm"
                          >
                            💳 Add Loan
                          </button>
                        )}
                        {canManageClients && (
                          active ? (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); requestClientAction(client.personal_info.id, 'deactivate', fullName); }}
                              className="block w-full text-left px-4 py-2 hover:bg-red-50 text-red-600 text-sm border-t border-gray-100"
                            >
                              🚫 Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCloseActions(); requestClientAction(client.personal_info.id, 'activate', fullName); }}
                              className="block w-full text-left px-4 py-2 hover:bg-green-50 text-green-600 text-sm border-t border-gray-100"
                            >
                              ✅ Activate
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit/Add Client Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
              title="Close"
            >
              ×
            </button>
            <div className="p-8 max-w-4xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800">
                {selectedClient ? 'Edit Client' : 'Add Client'}
              </h2>
              {modalMessage && (
                <div className={`p-2 rounded-lg mb-4 ${getModalMessageClass()}`}>
                  {modalMessage}
                </div>
              )}
              {selectedClient ? renderAccordionSections(false) : renderStepperForm()}
            </div>
          </div>
        </div>
      )}

      {/* Client Details Modal */}
      {showDetailsModal && detailsClient && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <button
              onClick={() => setShowDetailsModal(false)}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
              title="Close"
            >
              ×
            </button>
            <div className="p-8 max-w-4xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800">Client Details</h2>
              {renderAccordionSections(true, {
                // Personal info
                email: detailsClient.personal_info?.email || '',
                first_name: detailsClient.personal_info?.first_name || '',
                middle_name: detailsClient.personal_info?.middle_name || '',
                last_name: detailsClient.personal_info?.last_name || '',
                gender: detailsClient.personal_info?.gender || '',
                id_passport_no: detailsClient.personal_info?.id_passport_no || '',
                postal_address: detailsClient.personal_info?.postal_address || '',
                erf_no: detailsClient.personal_info?.erf_no || '',
                street_name: detailsClient.personal_info?.street_name || '',
                suburb: detailsClient.personal_info?.suburb || '',
                city: detailsClient.personal_info?.city || '',
                country: detailsClient.personal_info?.country || '',
                residential_address: detailsClient.personal_info?.residential_address || '',
                phone_number: detailsClient.personal_info?.phone_number || '',
                marital_status: detailsClient.personal_info?.marital_status || '',
                
                // Occupation info
                occupation: detailsClient.occupation_info?.occupation || '',
                employer_name: detailsClient.occupation_info?.employer_name || '',
                employer_phone: detailsClient.occupation_info?.employer_phone || '',
                employer_address: detailsClient.occupation_info?.employer_address || '',
                payslip_number: detailsClient.occupation_info?.payslip_number || '',
                
                // Bank info
                bank_name: detailsClient.bank_info?.bank_name || '',
                branch_code: detailsClient.bank_info?.branch_code || '',
                account_number: detailsClient.bank_info?.account_number || '',
                account_type: detailsClient.bank_info?.account_type || '',
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Loan Modal */}
      {showLoanModal && loanClient && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <button
              onClick={() => {
                setShowLoanModal(false);
                setLoanMessage('');
              }}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
              title="Close"
            >
              &times;
            </button>
            <div className="p-8 max-w-5xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800 flex items-center">
                <svg className="w-8 h-8 text-blue-600 mr-3 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <rect width="20" height="12" x="2" y="6" rx="2" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                Add Loan for {(() => {
                  const fullName = [
                    loanClient.personal_info.first_name,
                    loanClient.personal_info.middle_name,
                    loanClient.personal_info.last_name
                  ].filter(name => name).join(' ');
                  return fullName;
                })()}
              </h2>
              
              {/* Updated loan message display with proper error/success styling */}
              {loanMessage && (
                <div className={`mb-8 p-4 rounded-lg border flex items-center justify-between ${
                  loanMessage.includes('Failed') || loanMessage.includes('Error') || loanMessage.includes('error')
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-green-50 text-green-800 border-green-200'
                }`}>
                  <span>{loanMessage}</span>
                  <button
                    onClick={() => setLoanMessage('')}
                    className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
                    aria-label="Close"
                    title="Close"
                  >
                    ×
                  </button>
                </div>
              )}
              
              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleAddLoan();
                }}
              >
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
                  canAddLoan={canAddLoan}
                  showApplicationType={true}
                />

                {/* Action Buttons */}
                <div className="flex justify-end gap-4 pt-6 border-t mt-6">
                  <button
                    type="button"
                    onClick={() => setShowLoanModal(false)}
                    className="px-6 py-3 bg-gray-300 text-gray-800 rounded-lg hover:bg-gray-400 transition duration-200 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!canAddLoan}
                  >
                    {canAddLoan ? 'Add Loan' : 'Cannot Add Loan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Contract Modal */}
      {showContractModal && loanClient && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white w-full h-full overflow-auto relative p-0 rounded-none shadow-none">
            <button
              onClick={() => {
                setShowContractModal(false);
                // User cancelled the in-person signing; clear any cached pending loan ID
                window.__walkInPendingLoanId = null;
              }}
              className="absolute top-4 right-8 text-gray-600 hover:text-red-600 text-4xl font-bold z-10"
              title="Close"
            >
              &times;
            </button>
            <div className="p-8 max-w-5xl mx-auto">
              <h2 className="text-3xl font-bold mb-8 text-blue-800 flex items-center">
                <svg className="w-8 h-8 text-blue-600 mr-3 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 00-2-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Review Loan Agreement
              </h2>
              
              {/* Show error/success message */}
              {loanMessage && (
                <div className={`mb-8 p-4 rounded-lg border flex items-center justify-between ${
                  loanMessage.includes('Failed') || loanMessage.includes('Error') || loanMessage.includes('error')
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-green-50 text-green-800 border-green-200'
                }`}>
                  <span>{loanMessage}</span>
                  <button
                    onClick={() => setLoanMessage('')}
                    className="ml-4 px-2 py-1 rounded-full text-lg font-bold hover:bg-gray-200 focus:outline-none"
                    aria-label="Close"
                    title="Close"
                  >
                    ×
                  </button>
                </div>
              )}
              
              {/* Always show ContractPreview */}
              <ContractPreview
                loanData={{ ...loanForm, id: loanForm.id }} // If editing, or leave as is for new
                clientData={{
                  id: loanClient.personal_info.id, // <-- add this line
                  first_name: loanClient.personal_info.first_name,
                  middle_name: loanClient.personal_info.middle_name,
                  last_name: loanClient.personal_info.last_name,
                  id_passport_no: loanClient.personal_info.id_passport_no,
                  email: loanClient.personal_info.email,
                  phone_number: loanClient.personal_info.phone_number,
                  postal_address: loanClient.personal_info.postal_address,
                  erf_no: loanClient.personal_info.erf_no,
                  street_name: loanClient.personal_info.street_name,
                  suburb: loanClient.personal_info.suburb,
                  city: loanClient.personal_info.city,
                  country: loanClient.personal_info.country,
                  residential_address: loanClient.personal_info.residential_address,
                  marital_status: loanClient.personal_info.marital_status,

                  // Occupation details
                  occupation: loanClient.occupation_info.occupation,
                  employer_name: loanClient.occupation_info.employer_name,
                  payslip_number: loanClient.occupation_info.payslip_number,
                  employer_address: loanClient.occupation_info.employer_address,
                  employer_phone: loanClient.occupation_info.employer_phone,

                  // Bank details
                  bank_name: loanClient.bank_info.bank_name,
                  account_number: loanClient.bank_info.account_number,
                  branch_code: loanClient.bank_info.branch_code,
                  account_type: loanClient.bank_info.account_type
                }}
                onEdit={handleBackToLoanForm}
                onGenerate={handleGenerateContract}
                loading={isGeneratingContract}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageClients;