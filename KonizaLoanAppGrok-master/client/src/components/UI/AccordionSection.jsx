import React from 'react';

const SectionIcon = ({ type }) => {
  if (type === 'personal') {
    return (
      <svg className="w-6 h-6 text-blue-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
      </svg>
    );
  }
  if (type === 'occupation') {
    return (
      <svg className="w-6 h-6 text-yellow-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M9 9h6v6H9z" />
      </svg>
    );
  }
  if (type === 'bank') {
    return (
      <svg className="w-6 h-6 text-green-600 mr-2 inline-block" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <rect width="20" height="12" x="2" y="6" rx="2" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return null;
};

const AccordionSection = ({
  title,
  iconType,
  isOpen,
  onToggle,
  children,
  onSave,
  saveLabel,
  loading,
  message,
  messageType,
  readOnly = false
}) => {
  // Define color themes based on section type
  const getThemeColors = () => {
    switch (iconType) {
      case 'personal':
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          headerBg: 'bg-blue-50 hover:bg-blue-100',
          titleColor: 'text-blue-700',
          iconColor: 'text-blue-600'
        };
      case 'occupation':
        return {
          bg: 'bg-yellow-50',
          border: 'border-yellow-200',
          headerBg: 'bg-yellow-50 hover:bg-yellow-100',
          titleColor: 'text-yellow-700',
          iconColor: 'text-yellow-600'
        };
      case 'bank':
        return {
          bg: 'bg-green-50',
          border: 'border-green-200',
          headerBg: 'bg-green-50 hover:bg-green-100',
          titleColor: 'text-green-700',
          iconColor: 'text-green-600'
        };
      default:
        return {
          bg: 'bg-gray-50',
          border: 'border-gray-200',
          headerBg: 'bg-gray-50 hover:bg-gray-100',
          titleColor: 'text-gray-700',
          iconColor: 'text-gray-600'
        };
    }
  };

  const theme = getThemeColors();

  return (
    <div className={`rounded-lg shadow ${theme.border} border overflow-hidden`}>
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex justify-between items-center px-6 py-4 ${theme.headerBg} rounded-t-lg focus:outline-none transition-colors duration-200`}
      >
        <span className={`flex items-center font-semibold ${theme.titleColor} text-lg`}>
          <SectionIcon type={iconType} />
          {title}
        </span>
        <span className={`text-xl ${theme.titleColor}`}>{isOpen ? '−' : '+'}</span>
      </button>
      {isOpen && (
        <div className={`${theme.bg} p-6`}>
          <form
            onSubmit={e => {
              e.preventDefault();
              if (onSave) onSave();
            }}
          >
            {/* Modified: Removed the grid layout, allowing children to define their own layout */}
            <div className="w-full">{children}</div>
            
            {onSave && !readOnly && (
              <div className="pt-6 border-t border-gray-200 mt-6">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 font-semibold disabled:opacity-50"
                >
                  {loading ? 'Saving...' : saveLabel || 'Save'}
                </button>
              </div>
            )}
            {message && (
              <div
                className={`mt-4 p-4 rounded-lg border ${
                  messageType === 'success'
                    ? 'bg-green-50 text-green-800 border-green-200'
                    : messageType === 'error'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
              >
                {message}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};

export default AccordionSection;