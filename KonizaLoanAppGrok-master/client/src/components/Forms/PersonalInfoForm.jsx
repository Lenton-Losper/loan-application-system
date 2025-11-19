import React, { useRef, useEffect } from 'react';
import PhoneInput from '../UI/PhoneInput';
import { apiUrl } from '../../config/api';

const MARITAL_STATUSES = [
  'Single', 'Married', 'Divorced', 'Widowed', 'Separated', 'Customary Union', 'Other'
];
const GENDERS = ['Male', 'Female', 'Other'];

// Simple static country list for typeahead dropdown
const COUNTRIES = [
  'Afghanistan','Albania','Algeria','Andorra','Angola','Antigua and Barbuda','Argentina','Armenia','Australia','Austria','Azerbaijan',
  'Bahamas','Bahrain','Bangladesh','Barbados','Belarus','Belgium','Belize','Benin','Bhutan','Bolivia','Bosnia and Herzegovina','Botswana','Brazil','Brunei','Bulgaria','Burkina Faso','Burundi',
  'Cabo Verde','Cambodia','Cameroon','Canada','Central African Republic','Chad','Chile','China','Colombia','Comoros','Congo (Congo-Brazzaville)','Costa Rica','Côte d’Ivoire','Croatia','Cuba','Cyprus','Czechia',
  'Democratic Republic of the Congo','Denmark','Djibouti','Dominica','Dominican Republic',
  'Ecuador','Egypt','El Salvador','Equatorial Guinea','Eritrea','Estonia','Eswatini','Ethiopia',
  'Fiji','Finland','France',
  'Gabon','Gambia','Georgia','Germany','Ghana','Greece','Grenada','Guatemala','Guinea','Guinea-Bissau','Guyana',
  'Haiti','Honduras','Hungary',
  'Iceland','India','Indonesia','Iran','Iraq','Ireland','Israel','Italy',
  'Jamaica','Japan','Jordan',
  'Kazakhstan','Kenya','Kiribati','Kuwait','Kyrgyzstan',
  'Laos','Latvia','Lebanon','Lesotho','Liberia','Libya','Liechtenstein','Lithuania','Luxembourg',
  'Madagascar','Malawi','Malaysia','Maldives','Mali','Malta','Marshall Islands','Mauritania','Mauritius','Mexico','Micronesia','Moldova','Monaco','Mongolia','Montenegro','Morocco','Mozambique','Myanmar',
  'Namibia','Nauru','Nepal','Netherlands','New Zealand','Nicaragua','Niger','Nigeria','North Korea','North Macedonia','Norway',
  'Oman',
  'Pakistan','Palau','Panama','Papua New Guinea','Paraguay','Peru','Philippines','Poland','Portugal',
  'Qatar',
  'Romania','Russia','Rwanda',
  'Saint Kitts and Nevis','Saint Lucia','Saint Vincent and the Grenadines','Samoa','San Marino','Sao Tome and Principe','Saudi Arabia','Senegal','Serbia','Seychelles','Sierra Leone','Singapore','Slovakia','Slovenia','Solomon Islands','Somalia','South Africa','South Korea','South Sudan','Spain','Sri Lanka','Sudan','Suriname','Sweden','Switzerland','Syria',
  'Taiwan','Tajikistan','Tanzania','Thailand','Timor-Leste','Togo','Tonga','Trinidad and Tobago','Tunisia','Turkey','Turkmenistan','Tuvalu',
  'Uganda','Ukraine','United Arab Emirates','United Kingdom','United States','Uruguay','Uzbekistan',
  'Vanuatu','Vatican City','Venezuela','Vietnam',
  'Yemen',
  'Zambia','Zimbabwe'
];


const PersonalInfoForm = ({
  formData,
  setFormData,
  formErrors,
  idFile,
  setIdFile,
  idFileUrl,
  // Optional: pass document DB id and name to support API download
  idDocId,
  idDocName,
  // Proof Of Residence support
  porFile,
  setPorFile,
  porDocId,
  porDocName,
  readOnly = false,
  isNewClient = false
}) => {
  const idFileInputRef = useRef();
  const porFileInputRef = useRef();

  // Default country to Namibia if empty and editable (runs on mount or when readOnly toggles)
  useEffect(() => {
    if (!readOnly && (!formData?.country || formData.country.trim() === '')) {
      setFormData(prev => ({ ...prev, country: 'Namibia' }));
    }
  }, [readOnly]);

  // No internal phone parsing needed; PhoneInput handles composition

  const handleDownloadId = async (e) => {
    e.preventDefault();
    if (!idDocId) return;
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${apiUrl(`/api/document/download/${idDocId}`)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) throw new Error('Failed to download');
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = idDocName || 'identification.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {}
  };

  const handleDownloadPor = async (e) => {
    e.preventDefault();
    if (!porDocId) return;
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${apiUrl(`/api/document/download/${porDocId}`)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) throw new Error('Failed to download');
      const blob = await resp.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = porDocName || 'proof_of_residence';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {}
  };

  return (
    <div className="bg-blue-50 rounded-lg shadow p-6">
      <div className="flex items-center mb-6">
        <svg className="w-6 h-6 text-blue-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </svg>
        <h3 className="text-lg font-semibold text-blue-700">Personal Information</h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Email *</label>
          <input
            type="email"
            value={formData.email || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, email: e.target.value })}
            placeholder="Email"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.email && <p className="text-red-500 text-xs mt-1">{formErrors.email}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">First Name *</label>
          <input
            type="text"
            value={formData.first_name || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, first_name: e.target.value })}
            placeholder="First Name"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.first_name && <p className="text-red-500 text-xs mt-1">{formErrors.first_name}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Middle Name</label>
          <input
            type="text"
            value={formData.middle_name || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, middle_name: e.target.value })}
            placeholder="Middle Name"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
          />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Last Name *</label>
          <input
            type="text"
            value={formData.last_name || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, last_name: e.target.value })}
            placeholder="Last Name"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.last_name && <p className="text-red-500 text-xs mt-1">{formErrors.last_name}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Gender *</label>
          <select
            value={formData.gender || ''}
            disabled={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, gender: e.target.value })}
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          >
            <option value="">Select Gender</option>
            {GENDERS.map(gender => (
              <option key={gender} value={gender}>{gender}</option>
            ))}
          </select>
          {!readOnly && formErrors.gender && <p className="text-red-500 text-xs mt-1">{formErrors.gender}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">ID/Passport No *</label>
          <input
            type="text"
            value={formData.id_passport_no || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, id_passport_no: e.target.value })}
            placeholder="ID/Passport No"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.id_passport_no && <p className="text-red-500 text-xs mt-1">{formErrors.id_passport_no}</p>}
        </div>
        <div>
          <PhoneInput
            label="Phone Number"
            value={formData.phone_number || ''}
            onChange={(combined) => setFormData({ ...formData, phone_number: combined })}
            required={!readOnly}
            readOnly={readOnly}
          />
          {!readOnly && formErrors.phone_number && <p className="text-red-500 text-xs mt-1">{formErrors.phone_number}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Postal Address *</label>
          <input
            type="text"
            value={formData.postal_address || ''}
            readOnly={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, postal_address: e.target.value })}
            placeholder="Postal Address"
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          />
          {!readOnly && formErrors.postal_address && <p className="text-red-500 text-xs mt-1">{formErrors.postal_address}</p>}
        </div>
        {/* Structured Residential Address */}
        <div className="md:col-span-2">
          <label className="block text-sm font-semibold mb-2 text-gray-700">Residential Address</label>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <span className="block text-xs text-gray-600 mb-1">ERF No</span>
              <input
                type="text"
                value={formData.erf_no || ''}
                readOnly={readOnly}
                onChange={e => !readOnly && setFormData({ ...formData, erf_no: e.target.value })}
                placeholder="ERF No"
                className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
              />
            </div>
            <div>
              <span className="block text-xs text-gray-600 mb-1">Street Name</span>
              <input
                type="text"
                value={formData.street_name || ''}
                readOnly={readOnly}
                onChange={e => !readOnly && setFormData({ ...formData, street_name: e.target.value })}
                placeholder="Street Name"
                className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
              />
            </div>
            <div>
              <span className="block text-xs text-gray-600 mb-1">Location/Suburb</span>
              <input
                type="text"
                value={formData.suburb || ''}
                readOnly={readOnly}
                onChange={e => !readOnly && setFormData({ ...formData, suburb: e.target.value })}
                placeholder="Location/Suburb"
                className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
              />
            </div>
            <div>
              <span className="block text-xs text-gray-600 mb-1">City/Town</span>
              <input
                type="text"
                value={formData.city || ''}
                readOnly={readOnly}
                onChange={e => !readOnly && setFormData({ ...formData, city: e.target.value })}
                placeholder="City/Town"
                className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
              />
            </div>
            <div>
              <span className="block text-xs text-gray-600 mb-1">Country</span>
              {!readOnly ? (
                <>
                  <input
                    type="text"
                    list="countries-list"
                    value={formData.country || ''}
                    onChange={e => setFormData({ ...formData, country: e.target.value })}
                    placeholder="Country (default Namibia)"
                    className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500`}
                    autoComplete="off"
                  />
                  <datalist id="countries-list">
                    {COUNTRIES.map(c => (
                      <option value={c} key={c} />
                    ))}
                  </datalist>
                </>
              ) : (
                <input
                  type="text"
                  value={formData.country || ''}
                  readOnly
                  className={`w-full p-3 border border-gray-300 rounded-lg bg-gray-100`}
                />
              )}
            </div>
          </div>
          {/* Compose legacy residential_address to keep backward compatibility */}
          <input type="hidden" value={formData.residential_address || ''} readOnly />
          {!readOnly && formErrors.residential_address && (
            <p className="text-red-500 text-xs mt-1">{formErrors.residential_address}</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">Marital Status *</label>
          <select
            value={formData.marital_status || ''}
            disabled={readOnly}
            onChange={e => !readOnly && setFormData({ ...formData, marital_status: e.target.value })}
            className={`w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${readOnly ? 'bg-gray-100' : ''}`}
            required
          >
            <option value="">Select Marital Status</option>
            {MARITAL_STATUSES.map(status => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
          {!readOnly && formErrors.marital_status && <p className="text-red-500 text-xs mt-1">{formErrors.marital_status}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">
            ID/Passport PDF {isNewClient && "*"}
          </label>
          {!readOnly ? (
            <>
              <input
                type="file"
                accept="application/pdf"
                ref={idFileInputRef}
                onChange={e => setIdFile(e.target.files[0])}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {formErrors.idFile && <p className="text-red-500 text-xs mt-1">{formErrors.idFile}</p>}
              {idFile && <span className="text-xs text-gray-600">{idFile.name}</span>}
              {!isNewClient && (idDocId || idFileUrl) && (
                <div className="mt-2">
                  {/* If stored as a DB document and is an image, show preview */}
                  {idDocId ? (
                    (() => {
                      // We can't synchronously know mime type here; best-effort: check extension
                      const isImage = /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(idDocName || '');
                      if (isImage) {
                        const token = localStorage.getItem('token');
                        return (
                          <div>
                            {token ? (
                              <SecureInlineImage id={idDocId} alt="ID" />
                            ) : (
                              <button onClick={handleDownloadId} className="text-blue-700 underline text-xs">Download current ID/Passport</button>
                            )}
                          </div>
                        );
                      }
                      return (
                        <button onClick={handleDownloadId} className="text-blue-700 underline text-xs">
                          Download current ID/Passport PDF
                        </button>
                      );
                    })()
                  ) : (
                    (() => {
                      const isImage = /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(idFileUrl || '');
                      if (isImage) {
                        return (
                          <a href={`${apiUrl(idFileUrl)}`} target="_blank" rel="noopener noreferrer">
                            <img src={`${apiUrl(idFileUrl)}`} alt="ID" style={{ maxHeight: 200, objectFit: 'contain' }} />
                          </a>
                        );
                      }
                      return (
                        <a
                          href={`${apiUrl(idFileUrl)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 underline text-xs"
                          download
                        >
                          Download current ID/Passport PDF
                        </a>
                      );
                    })()
                  )}
                  <p className="text-xs text-gray-500 mt-1">Leave empty to keep current file</p>
                </div>
              )}
            </>
          ) : (
            (idDocId || idFileUrl) ? (
              idDocId ? (
                <button onClick={handleDownloadId} className="text-blue-700 underline text-xs">
                  Download ID/Passport PDF
                </button>
              ) : (
                <a
                  href={`${apiUrl(idFileUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline text-xs"
                  download
                >
                  Download ID/Passport PDF
                </a>
              )
            ) : (
              <span className="text-xs text-gray-500">Not uploaded</span>
            )
          )}
        </div>
        {/* Proof Of Residence Upload */}
        <div className="md:col-span-2">
          <label className="block text-sm font-semibold mb-2 text-gray-700">
            Proof Of Residence (Municipality Bill or Rental Contract) {isNewClient && '*'}
          </label>
          {!readOnly ? (
            <>
              <input
                type="file"
                accept="application/pdf,image/*"
                ref={porFileInputRef}
                onChange={e => setPorFile && setPorFile(e.target.files[0])}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {!readOnly && formErrors?.porFile && <p className="text-red-500 text-xs mt-1">{formErrors.porFile}</p>}
              {porFile && <span className="text-xs text-gray-600">{porFile.name}</span>}
              {!isNewClient && (porDocId) && (
                <div className="mt-2">
                  {/* Preview if image, otherwise provide download link */}
                  {(() => {
                    const isImage = /(\.jpg|\.jpeg|\.png|\.gif|\.bmp|\.webp)$/i.test(porDocName || '');
                    if (isImage) {
                      const token = localStorage.getItem('token');
                      return token ? (
                        <SecureInlineImage id={porDocId} alt="Proof Of Residence" />
                      ) : (
                        <button onClick={handleDownloadPor} className="text-blue-700 underline text-xs">Download current Proof Of Residence</button>
                      );
                    }
                    return (
                      <button onClick={handleDownloadPor} className="text-blue-700 underline text-xs">
                        Download current Proof Of Residence
                      </button>
                    );
                  })()}
                  <p className="text-xs text-gray-500 mt-1">Leave empty to keep current file</p>
                </div>
              )}
            </>
          ) : (
            porDocId ? (
              <button onClick={handleDownloadPor} className="text-blue-700 underline text-xs">
                Download Proof Of Residence
              </button>
            ) : (
              <span className="text-xs text-gray-500">Not uploaded</span>
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default PersonalInfoForm;

// Secure inline image preview for client documents
const SecureInlineImage = ({ id, alt }) => {
  const [url, setUrl] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    const token = localStorage.getItem('token');
    (async () => {
      try {
        const resp = await fetch(apiUrl(`/api/document/${id}/view`), { headers: { Authorization: `Bearer ${token}` } });
        if (!resp.ok) return;
        const blob = await resp.blob();
        const obj = URL.createObjectURL(blob);
        if (alive) setUrl(obj);
      } catch {}
    })();
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  if (!url) return (
    <div style={{ maxHeight: 200 }} className="bg-white rounded flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  return <img src={url} alt={alt} style={{ maxHeight: 200, objectFit: 'contain' }} />;
};