import React, { useEffect, useMemo, useState } from 'react';

// Minimal, reusable phone input with dial code selector and emoji flags
// Props:
// - label?: string
// - value: string (combined number, e.g., +264811234567)
// - onChange: (combined: string) => void
// - required?: boolean
// - readOnly?: boolean
// - className?: string
// - selectClassName?: string
// - inputClassName?: string
// - defaultDialCode?: string (default '+264')
// - disabled?: boolean
// - id?: string

const COUNTRY_DIAL_CODES = [
  { name: 'Namibia', code: '+264', flag: '🇳🇦' },
  { name: 'South Africa', code: '+27', flag: '🇿🇦' },
  { name: 'Angola', code: '+244', flag: '🇦🇴' },
  { name: 'Botswana', code: '+267', flag: '🇧🇼' },
  { name: 'Zambia', code: '+260', flag: '🇿🇲' },
  { name: 'Zimbabwe', code: '+263', flag: '🇿🇼' },
  { name: 'Lesotho', code: '+266', flag: '🇱🇸' },
  { name: 'Eswatini', code: '+268', flag: '🇸🇿' },
  { name: 'Nigeria', code: '+234', flag: '🇳🇬' },
  { name: 'Kenya', code: '+254', flag: '🇰🇪' },
  { name: 'United Kingdom', code: '+44', flag: '🇬🇧' },
  { name: 'United States', code: '+1', flag: '🇺🇸' }
];

const PhoneInput = ({
  label,
  value,
  onChange,
  required = false,
  readOnly = false,
  className = '',
  selectClassName = '',
  inputClassName = '',
  defaultDialCode = '+264',
  disabled = false,
  id
}) => {
  const [dial, setDial] = useState(defaultDialCode);
  const [local, setLocal] = useState('');

  // Parse incoming value into dial + local
  useEffect(() => {
    const raw = value || '';
    const match = COUNTRY_DIAL_CODES.find(c => raw.startsWith(c.code));
    const effectiveDial = match ? match.code : defaultDialCode;
    setDial(effectiveDial);
    const rest = raw.startsWith(effectiveDial)
      ? raw.slice(effectiveDial.length)
      : raw.replace(/^\+/, '');
    setLocal(rest);
  }, [value, defaultDialCode]);

  const composed = useMemo(() => {
    const digits = (local || '').replace(/\D/g, '');
    return digits ? `${dial}${digits}` : dial;
  }, [dial, local]);

  const handleDialChange = (e) => {
    const newDial = e.target.value;
    setDial(newDial);
    onChange && onChange(newDial + (local ? local.replace(/\D/g, '') : ''));
  };

  const handleLocalChange = (e) => {
    const raw = e.target.value;
    setLocal(raw);
    onChange && onChange(dial + raw.replace(/\D/g, ''));
  };

  if (readOnly) {
    return (
      <div className={className}>
        {label && (
          <label className="block text-sm font-semibold mb-2 text-gray-700" htmlFor={id}>{label}{required && ' *'}</label>
        )}
        <input
          id={id}
          type="text"
          value={value || ''}
          readOnly
          className={`w-full p-3 border border-gray-300 rounded-lg bg-gray-100 ${inputClassName}`}
        />
      </div>
    );
  }

  return (
    <div className={className}>
      {label && (
        <label className="block text-sm font-semibold mb-2 text-gray-700" htmlFor={id}>{label}{required && ' *'}</label>
      )}
      <div className="grid grid-cols-3 gap-2">
        <select
          id={id ? `${id}-dial` : undefined}
          value={dial}
          onChange={handleDialChange}
          className={`col-span-1 w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white ${selectClassName}`}
          disabled={disabled}
        >
          {COUNTRY_DIAL_CODES.map(c => (
            <option key={c.code} value={c.code}>{`${c.flag} ${c.name} (${c.code})`}</option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          value={local}
          onChange={handleLocalChange}
          placeholder="Local number (digits only)"
          className={`col-span-2 w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${inputClassName}`}
          required={required}
          disabled={disabled}
        />
      </div>
    </div>
  );
};

export default PhoneInput;
