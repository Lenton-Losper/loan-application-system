import React, { useState, useRef, useEffect } from 'react';
import SignaturePad from '../components/SignaturePad'; // Adjust import path as needed
import TermsAndConditions from '../components/TermsAndConditions';
import ClientInformationConsentAgreement from './ClientInformationConsentAgreement';
import DebitOrderConsentAgreement from './DebitOrderConsentAgreement';
import AnnexureA from './AnnexureA';

const ContractPreview = ({ loanData, clientData, onEdit, onGenerate, loading, references, setReferences, initialValues }) => {
  // Use local state if references prop is not provided (for staff/admin)
  const [localReferences, setLocalReferences] = useState({
    reference1_name: clientData?.reference1_name || '',
    reference1_tel: clientData?.reference1_tel || '',
    reference2_name: clientData?.reference2_name || '',
    reference2_tel: clientData?.reference2_tel || ''
  });
  const effectiveReferences = references ?? localReferences;
  const effectiveSetReferences = setReferences ?? setLocalReferences;
  
  // Determine if this is client-side review (references are controlled by parent)
  const isClientReview = Boolean(references && setReferences);
  
  // Add state for signatures
  const [signature, setSignature] = useState(initialValues?.signature || null);
  const [lenderSignature, setLenderSignature] = useState(initialValues?.lenderSignature || null);
  const [witness1Signature, setWitness1Signature] = useState(initialValues?.witness1Signature || null);
  const [witness2Signature, setWitness2Signature] = useState(initialValues?.witness2Signature || null);

  // Add state for initials
  const [borrowerInitials, setBorrowerInitials] = useState(initialValues?.initials?.borrowerInitials || null);
  const [lenderInitials, setLenderInitials] = useState(initialValues?.initials?.lenderInitials || null);
  const [witness1Initials, setWitness1Initials] = useState(initialValues?.initials?.witness1Initials || null);
  const [witness2Initials, setWitness2Initials] = useState(initialValues?.initials?.witness2Initials || null);
  
  // Add state for tracking scroll to bottom of terms
  const [termsScrolledToBottom, setTermsScrolledToBottom] = useState(false);
  const termsContainerRef = useRef(null);

  // Add state for error message
  const [errorMessage, setErrorMessage] = useState('');

  // Add state for signature locations
  const [signatureLocations, setSignatureLocations] = useState(
    initialValues?.signatureLocations || {
      borrowerLocation: 'Windhoek',
      lenderLocation: 'Windhoek'
    }
  );
  
  // Scroll tracking function for the terms container
  const handleTermsScroll = () => {
    if (termsContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = termsContainerRef.current;
      // Check if user has scrolled to bottom (within 20px of the bottom)
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 20;
      if (isAtBottom && !termsScrolledToBottom) {
        setTermsScrolledToBottom(true);
      }
    }
  };
  
  // Add effect to show message when terms are scrolled to bottom
  useEffect(() => {
    if (termsScrolledToBottom && isClientReview) {
      setErrorMessage("Thank you for reading the terms. You can now sign the contract.");
      setTimeout(() => setErrorMessage(""), 3000);
    }
  }, [termsScrolledToBottom, isClientReview]);

  // Handle input changes
  const handleReferenceChange = (e) => {
    const { name, value } = e.target;
    if (typeof effectiveSetReferences === 'function') {
      effectiveSetReferences(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  // Handle location input changes
  const handleLocationChange = (e) => {
    const { name, value } = e.target;
    setSignatureLocations(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Validation for reference details and signature
  const validateForm = () => {
    // If client-side: only borrower and witness 1 required
    if (isClientReview) {
      // Check if terms have been scrolled through
      if (!termsScrolledToBottom) {
        setErrorMessage("Please scroll through and read the entire loan agreement before signing the contract");
        return false;
      }
      if (!effectiveReferences || !effectiveReferences.reference1_name || !effectiveReferences.reference1_tel || 
          !effectiveReferences.reference2_name || !effectiveReferences.reference2_tel) {
        setErrorMessage("Please fill in all reference details before generating the contract");
        return false;
      }
      if (!signature) {
        setErrorMessage("Please sign as Borrower before generating");
        return false;
      }
      if (!borrowerInitials) {
        setErrorMessage("Please provide Borrower's initials before generating");
        return false;
      }
      if (!witness1Signature) {
        setErrorMessage("Please sign as Witness 1 before generating");
        return false;
      }
      if (!witness1Initials) {
        setErrorMessage("Please provide Witness 1's initials before generating");
        return false;
      }
      // Lender and Witness 2 signature/initials are optional for client-side
      setErrorMessage('');
      return true;
    } else {
      // Staff/admin workflow: require ALL signatures and initials
      if (!signature) {
        setErrorMessage("Please sign as Borrower before generating");
        return false;
      }
      if (!borrowerInitials) {
        setErrorMessage("Please provide Borrower's initials before generating");
        return false;
      }
      if (!lenderSignature) {
        setErrorMessage("Please sign as Lender before generating");
        return false;
      }
      if (!lenderInitials) {
        setErrorMessage("Please provide Lender's initials before generating");
        return false;
      }
      if (!witness1Signature) {
        setErrorMessage("Please sign as Witness 1 before generating");
        return false;
      }
      if (!witness1Initials) {
        setErrorMessage("Please provide Witness 1's initials before generating");
        return false;
      }
      if (!witness2Signature) {
        setErrorMessage("Please sign as Witness 2 before generating");
        return false;
      }
      if (!witness2Initials) {
        setErrorMessage("Please provide Witness 2's initials before generating");
        return false;
      }
      setErrorMessage('');
      return true;
    }
  };

  // Modified onGenerate to include references, signature, and initials
  const handleGenerate = () => {
    if (!validateForm()) {
      return;
    }
    // Create updated client data with references, signature, and initials
    const updatedClientData = {
      ...clientData,
      // Use effectiveReferences so staff/walk-in flow includes locally entered refs
      ...effectiveReferences,
      signature,
      lenderSignature,
      witness1Signature,
      witness2Signature,
      initials: {
        borrowerInitials,
        lenderInitials,
        witness1Initials,
        witness2Initials
      },
      signatureLocations
    };
    onGenerate(updatedClientData);
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString();
  };
  
  const calculateTotalAmount = () => {
    const principal = parseFloat(loanData.principal_amount) || 0;
    const interest = parseFloat(loanData.interest_rate) || 0;
    const total = principal + (principal * interest / 100);
    return total.toFixed(2);
  };

  return (
    <div className="contract-preview bg-white p-2 sm:p-4 md:p-6 border rounded-lg shadow-md">
      {/* Title - Always visible outside the scrollable area */}
      <div className="text-center mb-4">
        <h1 className="text-xl sm:text-2xl font-bold mb-1 sm:mb-2">LOAN AGREEMENT</h1>
        <p className="text-xs sm:text-sm text-gray-500">Contract Preview - Please review before signing</p>
      </div>
      
      {/* SECTION 1: Scrollable Container for contract terms only */}
      <div className="mb-8">
        <h3 className="text-lg font-semibold mb-3 border-b pb-1">Contract Terms</h3>
        <div 
          ref={termsContainerRef} 
          onScroll={handleTermsScroll}
          className="border border-gray-300 rounded p-3 max-h-[300px] sm:max-h-[350px] overflow-y-auto"
        >
          {isClientReview && (
            <div className="bg-blue-50 text-blue-800 p-2 text-center text-sm border-b border-blue-100 mb-3">
              Please scroll through and read the entire loan agreement before signing
            </div>
          )}
        
          {/* Loan Documents Section - Only shown for staff/admin */}
          {!isClientReview && (
            <div className="mb-4 sm:mb-6 border border-gray-200 p-2 sm:p-4 rounded-lg bg-gray-50">
              <div className="flex items-center mb-2">
                <svg className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 7v10a2 2 0 002 2h6a2 2 0 002-2V7" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h10M7 7V5a2 2 0 012-2h6a2 2 0 012 2v2" />
                </svg>
                <h3 className="text-base sm:text-lg font-semibold text-blue-700">Loan Documents</h3>
              </div>
              
              {(Array.isArray(loanData?.documents) && loanData.documents.length > 0) ? (
                <ul className="list-disc ml-8">
                  {loanData.documents.map((doc, idx) => {
                    let url = doc.url || doc.path;
                    if (!url && doc.file_path) {
                      url = `/uploads/${doc.file_path}`;
                    } else if (!url && typeof doc === 'string') {
                      url = `/uploads/${doc}`;
                    }
                    return (
                      <li key={idx} className="mb-1">
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
                          {doc.document_type || doc.name || doc.filename || (typeof doc === 'string' ? doc.split('/').pop() : 'Document')}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div>
                  <span className="text-gray-500 ml-8">No documents uploaded</span>
                  <p className="text-xs text-gray-400 ml-8">Loan ID: {loanData?.id}</p>
                </div>
              )}
            </div>
          )}
          
          {/* Show client information for client reviews */}
          {isClientReview && (
            <div>
              <div className="text-center mb-3 sm:mb-4">
                <p className="text-sm sm:text-base">Date: {formatDate(new Date())}</p>
              </div>

              <div className="mb-4 sm:mb-6">
                <p className="text-center font-medium text-sm sm:text-base mb-2 sm:mb-4">This Loan Agreement ("Agreement") is entered into between:</p>
                
                {/* Center-aligned layout for lender and borrower */}
                <div className="flex flex-col gap-4 sm:gap-6 my-3 sm:my-4 text-xs sm:text-sm md:text-base">
                  {/* Lender section - centered */}
                  <div className="border-b pb-2 sm:pb-4 text-center">
                    <p className="font-bold mb-1 sm:mb-2">LENDER:</p>
                    <p>KonIza Financial Services CC</p>
                    <p>P/Bag 31140, Pioneers Park, Windhoek</p>
                    <p>ERF 6239, Samuel Shikomba Street Windhoek</p>
                    <p>Email: info@konizafs.com</p>
                    <p>Tel: +264 81 866 9826</p>
                  </div>
                  
                  {/* Borrower section - centered */}
                  <div className="text-center">
                    <p className="font-bold mb-1 sm:mb-2">BORROWER:</p>
                    <p>{clientData.first_name} {clientData.middle_name || ''} {clientData.last_name}</p>
                    <p>ID/Passport No: {clientData.id_passport_no}</p>
                    <p>Address: {clientData.residential_address}</p>
                    <p>Phone: {clientData.phone_number}</p>
                    <p>Email: {clientData.email}</p>
                    <p>Postal Address: {clientData.postal_address}</p>
                  </div>
                </div>
              </div>

              {/* Borrower's Personal Information Section */}
              <div className="contract-sections space-y-2 sm:space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold mb-2 sm:mb-4">BORROWER'S PERSONAL INFORMATION:</h2>
                  
                  {/* Personal Information Section */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-1 sm:gap-y-2 text-xs sm:text-sm">
                    <div className="flex">
                      <p className="font-medium w-32">Postal Address:</p>
                      <p className="border-b border-gray-400 flex-grow">
                        {clientData.postal_address || '_______________________'}
                      </p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-24">Tel no:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.phone_number || '_______________________'}</p>
                    </div>
                    
                    <div className="col-span-2 flex">
                      <p className="font-medium w-32">Physical Address:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.residential_address || '___________________________________________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Marital Status:</p>
                      <p className="border-b border-gray-400 flex-grow">
                        {clientData.marital_status || '_______________________'}
                      </p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">I.D./Passport No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.id_passport_no || '_______________________'}</p>
                    </div>
                  </div>
                  
                  <div className="border-t-2 border-gray-600 my-4"></div>
                  
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                    <div className="flex">
                      <p className="font-medium w-32">Occupation:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.occupation || '_______________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Employer Tel no:</p>
                      <p className="border-b border-gray-400 flex-grow">
                        {clientData.employer_phone || '_______________________'}
                      </p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Employer Name:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.employer_name || '_______________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Employer Address:</p>
                      <p className="border-b border-gray-400 flex-grow">
                        {clientData.employer_address || '_______________________'}
                      </p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Payslip No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.payslip_number || '_______________________'}</p>
                    </div>
                  </div>
                  
                  <div className="border-t-2 border-gray-600 my-4"></div>
                  
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                    <div className="flex">
                      <p className="font-medium w-24">Bank:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.bank_name || '_______________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-24">Branch:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.branch_code || '_______________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Bank Account No:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.account_number || '_______________________'}</p>
                    </div>
                    
                    <div className="flex">
                      <p className="font-medium w-32">Type of Account:</p>
                      <p className="border-b border-gray-400 flex-grow">{clientData.account_type || '_______________________'}</p>
                    </div>
                  </div>
                  
                  <div className="border-t-2 border-gray-600 my-4"></div>
                </div>
              </div>
            </div>
          )}

          {/* LOAN DETAILS Section - Now inside scrollable container */}
          <div className="mt-4 sm:mt-8">
            <h2 className="text-base sm:text-lg font-bold mb-2 sm:mb-4">LOAN DETAILS</h2>
            
            <div className="border border-gray-800 overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <tbody>
                  <tr>
                    <td className="border border-gray-800 p-2 w-1/4 align-top">
                      <p className="font-bold">LOAN AMOUNT</p>
                      <p className="mt-2">Paid to Borrower</p>
                      <p className="mt-2">N${parseFloat(loanData.principal_amount).toFixed(2)}</p>
                    </td>
                    <td className="border border-gray-800 p-2 w-1/4 align-top">
                      <p className="font-bold">FINANCE CHARGES AT</p>
                      <p className="mt-2 uppercase text-xs">
                        {loanData.interest_rate}% fixed interest rate
                      </p>
                      <p className="mt-2">
                       Interest Amount N${(parseFloat(loanData.principal_amount) * parseFloat(loanData.interest_rate) / 100).toFixed(2)}
                      </p>
                    </td>
                    <td className="border border-gray-800 p-2 w-1/4 align-top">
                      <p className="font-bold">TOTAL REPAYABLE</p>
                      <p className="mt-6">N${calculateTotalAmount()}</p>
                    </td>
                    <td className="border border-gray-800 p-2 w-1/4 align-top">
                      <p className="font-bold">INSTALMENT AMOUNT</p>
                      <p className="mt-2">N${parseFloat(loanData.monthly_payment).toFixed(2)}</p>
                      
                      <p className="mt-3 text-xs">First instalment due date:</p>
                      <p>{formatDate(loanData.start_date)}</p>
                      
                      <p className="mt-2 text-xs">Last instalment due date:</p>
                      <p>{formatDate(loanData.due_date)}</p>
                      
                      <p className="mt-2 text-xs">Number of instalments:</p>
                      <p>{loanData.duration_months}</p>
                      
                      <p className="mt-2 text-xs">Frequency (monthly):</p>
                      <p>Monthly</p>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan="4" className="border border-gray-800 p-2">
                      <p>
                        Penalty interest will be charged at <span className="underline">{'5'}%</span> per month on the outstanding amount.
                      </p>
                      <p className="text-xs italic">
                        (The penalty interest may not exceed 5% per month and may not be charged for a period of more than three (3) months).
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* PERIOD OF LOAN section - only shown for client review */}
          {isClientReview && (
            <div className="mt-4 sm:mt-8 border border-gray-800 p-2 sm:p-4">
              <h2 className="font-bold uppercase text-sm sm:text-base mb-2 sm:mb-4">PERIOD OF LOAN</h2>
                
              <p className="mb-4">
                The Borrower shall repay the capital amount including interest (as stated above) on or before <span className="border-b border-black px-4">
                  {formatDate(loanData.due_date)}
                </span>.
              </p>
              
              {/* Terms and Conditions */}
              <TermsAndConditions />
              <br/>
              
              {/* Consent Agreements */}
              <div className="my-4">
                <ClientInformationConsentAgreement />
                <DebitOrderConsentAgreement />
              </div>
              
              {/* Annexure A */}
              <div className="my-6 border-t pt-4 border-gray-300">
                <AnnexureA />
              </div>
              
              <p className="mb-6">
                I acknowledge that this agreement has been completed in full prior to my signature.
              </p>
              
              {/* Visual indicator to show user needs to scroll to bottom */}
              {!termsScrolledToBottom && isClientReview && (
                <div className="sticky bottom-0 bg-yellow-100 text-yellow-800 p-2 text-center text-sm border-t border-yellow-200">
                  Please scroll to the end to acknowledge you have read the entire loan agreement
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      
      {/* SECTION 2: References and Signatures */}
      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3 border-b pb-1">References and Signatures</h3>
        
        {/* References section */}
        <div className="mb-6">
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <h4 className="font-medium mb-3 border-b pb-2">References <span className="text-red-500">*</span></h4>
            <p className="text-xs text-red-500 mb-3">All reference fields are required</p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium w-6">1.</p>
                  <p className="font-medium">Name: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="text"
                  name="reference1_name"
                  value={effectiveReferences.reference1_name}
                  onChange={handleReferenceChange}
                  className={`border ${!effectiveReferences.reference1_name ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference name"
                  required
                />
              </div>
            
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium">Tel No: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="tel"
                  name="reference1_tel"
                  value={effectiveReferences.reference1_tel}
                  onChange={(e) => {
                    // Only allow numbers
                    const value = e.target.value.replace(/\D/g, '');
                    const event = { target: { name: e.target.name, value } };
                    handleReferenceChange(event);
                  }}
                  className={`border ${!effectiveReferences.reference1_tel ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference phone number"
                  pattern="[0-9]*"
                  required
                />
              </div>
              
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium w-6">2.</p>
                  <p className="font-medium">Name: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="text"
                  name="reference2_name"
                  value={effectiveReferences.reference2_name}
                  onChange={handleReferenceChange}
                  className={`border ${!effectiveReferences.reference2_name ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference name"
                  required
                />
              </div>
              
              <div className="flex flex-col">
                <div className="flex items-center mb-1">
                  <p className="font-medium">Tel No: <span className="text-red-500">*</span></p>
                </div>
                <input 
                  type="tel"
                  name="reference2_tel"
                  value={effectiveReferences.reference2_tel}
                  onChange={(e) => {
                    // Only allow numbers
                    const value = e.target.value.replace(/\D/g, '');
                    const event = { target: { name: e.target.name, value } };
                    handleReferenceChange(event);
                  }}
                  className={`border ${!effectiveReferences.reference2_tel ? 'border-red-400' : 'border-gray-300'} rounded py-2 px-3 w-full bg-gray-50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500`}
                  placeholder="Enter reference phone number"
                  pattern="[0-9]*"
                  required
                />
              </div>
            </div>
          </div>
        </div>
        
        {/* Signature section */}
        <div className="mt-6 pt-4">
          <h4 className="font-medium mb-4 text-lg">Signatures</h4>
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 mb-4">
            <p className="mb-4 flex items-baseline flex-wrap text-xs sm:text-sm">
              <span className="mr-2 font-medium">Signed at</span> 
              <input 
                type="text"
                name="borrowerLocation"
                value={signatureLocations.borrowerLocation}
                onChange={handleLocationChange}
                className="border-b border-black px-2 py-1 mr-2 min-w-[80px] sm:min-w-[100px] max-w-[150px] text-xs sm:text-sm bg-transparent"
                required
              /> 
              <span className="mr-2">on this</span>
              <span className="border-b border-black px-2 py-1 mx-1 inline-block w-8 sm:w-10 text-center">
                {new Date().getDate()}
              </span>
              <span className="mr-2">day of</span>
              <span className="border-b border-black px-2 py-1 mx-1 inline-block w-24 sm:w-32 text-center">
                {new Date().toLocaleString('default', { month: 'long' })}
              </span>
              <span className="mr-1">20</span>
              <span className="border-b border-black px-2 py-1 inline-block w-8 sm:w-10 text-center">
                {new Date().getFullYear().toString().substr(-2)}
              </span>.
            </p>
            
            <div className={`grid ${isClientReview ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'} gap-6 mb-6`}>
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                {/* Borrower Signature */}
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Borrower's Signature</h5>
                  {signature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={signature} alt="Borrower's Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="borrower-signature-pad">
                      <SignaturePad 
                        onSignatureChange={setSignature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSignature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#borrower-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Signature of Borrower)</p>
                  
                  {/* Borrower Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Borrower's Initials:</span>
                      {borrowerInitials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={borrowerInitials} alt="Borrower Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="borrower-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setBorrowerInitials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setBorrowerInitials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#borrower-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Witness 1 Signature & Initials */}
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Witness 1 Signature</h5>
                  {witness1Signature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={witness1Signature} alt="Witness 1 Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="witness1-signature-pad">
                      <SignaturePad 
                        onSignatureChange={setWitness1Signature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setWitness1Signature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#witness1-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Witness 1 Signature)</p>
                  
                  {/* Witness 1 Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Witness 1 Initials:</span>
                      {witness1Initials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={witness1Initials} alt="Witness 1 Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="witness1-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setWitness1Initials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setWitness1Initials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#witness1-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {!isClientReview && (
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Lender's Signature</h5>
                  {lenderSignature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={lenderSignature} alt="Lender Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="lender-signature-pad">
                      <SignaturePad
                        onSignatureChange={setLenderSignature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setLenderSignature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#lender-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Signature of Lender)</p>
                  
                  {/* Lender Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Lender's Initials:</span>
                      {lenderInitials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={lenderInitials} alt="Lender Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="lender-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setLenderInitials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setLenderInitials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#lender-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}
              
              {!isClientReview && (
              <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <h5 className="font-medium mb-3 text-center">Witness 2 Signature</h5>
                  {witness2Signature ? (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden">
                      <img src={witness2Signature} alt="Witness 2 Signature" className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="border-2 border-gray-300 rounded-md bg-white h-24 w-72 sm:w-80 mx-auto mb-3 flex items-center justify-center overflow-hidden" id="witness2-signature-pad">
                      <SignaturePad
                        onSignatureChange={setWitness2Signature}
                        height={96}
                        width={320}
                        backgroundColor="rgba(255, 255, 255, 1)"
                        hideInterface={true}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mb-3 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setWitness2Signature(null);
                        // Also clear the canvas
                        const sigCanvas = document.querySelector("#witness2-signature-pad canvas");
                        if (sigCanvas && sigCanvas.getContext) {
                          const context = sigCanvas.getContext("2d");
                          context.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
                        }
                      }}
                      className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm transition"
                    >
                      Clear
                    </button>
                  </div>
                  <p className="text-center mb-4 text-sm text-gray-600">(Witness 2 Signature)</p>
                  
                  {/* Witness 2 Initials */}
                  <div className="mt-2 border-t border-gray-200 pt-4 w-full">
                    <div className="flex flex-col items-center">
                      <span className="text-sm font-medium mb-2">Witness 2 Initials:</span>
                      {witness2Initials ? (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden">
                          <img src={witness2Initials} alt="Witness 2 Initials" className="h-full w-full object-contain" />
                        </div>
                      ) : (
                        <div className="border-2 border-gray-300 rounded-md bg-white h-14 w-32 mb-3 flex items-center justify-center overflow-hidden" id="witness2-initials-pad">
                          <SignaturePad 
                            onSignatureChange={setWitness2Initials}
                            height={56}
                            width={128}
                            backgroundColor="rgba(255, 255, 255, 1)"
                            hideInterface={true}
                          />
                        </div>
                      )}
                      <div className="flex space-x-2 mb-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setWitness2Initials(null);
                            // Also clear the canvas
                            const initialsCanvas = document.querySelector("#witness2-initials-pad canvas");
                            if (initialsCanvas && initialsCanvas.getContext) {
                              const context = initialsCanvas.getContext("2d");
                              context.clearRect(0, 0, initialsCanvas.width, initialsCanvas.height);
                            }
                          }}
                          className="px-3 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs transition"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row justify-end space-y-2 sm:space-y-0 sm:space-x-4 mt-8">
        <button
          type="button"
          onClick={onEdit}
          className="px-5 sm:px-6 py-2.5 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 text-sm sm:text-base font-medium transition shadow-sm"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || (isClientReview && !termsScrolledToBottom)}
          className={`px-5 sm:px-6 py-2.5 ${
            loading || (isClientReview && !termsScrolledToBottom) ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
          } text-white rounded-md text-sm sm:text-base font-medium transition shadow-sm`}
        >
          {loading ? 'Generating...' : 'Submit Contract'}
        </button>
      </div>
      
      {/* Help text for disabled button */}
      {isClientReview && !termsScrolledToBottom && (
        <div className="mt-2 text-xs text-center text-amber-600 bg-amber-50 p-2 rounded-md border border-amber-200">
          Please scroll through the entire loan agreement to enable the submit button
        </div>
      )}

      {/* Display error message if exists */}
      {errorMessage && (
        <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-md border border-red-200">
          {errorMessage}
        </div>
      )}
    </div>
  );
};

export default ContractPreview;
