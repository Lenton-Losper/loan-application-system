import React from 'react';

/**
 * Form - A reusable form container with consistent styling
 */
const Form = ({ 
  onSubmit, 
  children, 
  className = '' 
}) => {
  return (
    <form 
      onSubmit={(e) => {
        e.preventDefault();
        if (onSubmit) onSubmit(e);
      }}
      className={`space-y-5 ${className}`}
    >
      {children}
    </form>
  );
};

/**
 * FormSection - A section within a form with optional title
 */
export const FormSection = ({ 
  title, 
  subtitle, 
  children,
  className = ''
}) => {
  return (
    <div className={`space-y-4 ${className}`}>
      {title && (
        <div>
          <h3 className="text-sm font-medium text-gray-800">{title}</h3>
          {subtitle && (
            <p className="mt-1 text-xs text-gray-500">{subtitle}</p>
          )}
        </div>
      )}
      <div className="space-y-4">
        {children}
      </div>
    </div>
  );
};

/**
 * FormRow - A responsive row for form fields
 */
export const FormRow = ({ 
  children,
  cols = 1
}) => {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
  };

  return (
    <div className={`grid ${gridCols[cols]} gap-4`}>
      {children}
    </div>
  );
};

/**
 * FormField - A form field with label and optional helper text
 */
export const FormField = ({ 
  label, 
  htmlFor,
  error,
  helper,
  required = false,
  className = '',
  children
}) => {
  return (
    <div className={className}>
      {label && (
        <label 
          htmlFor={htmlFor} 
          className="block mb-1 text-xs font-medium text-gray-700"
        >
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      {children}
      {helper && !error && (
        <p className="mt-1 text-xs text-gray-500">{helper}</p>
      )}
      {error && (
        <p className="mt-1 text-xs text-red-500">{error}</p>
      )}
    </div>
  );
};

/**
 * Input - A styled input field
 */
export const Input = React.forwardRef(({ 
  type = 'text', 
  className = '', 
  error,
  ...props 
}, ref) => {
  return (
    <input
      type={type}
      ref={ref}
      className={`
        w-full px-3 py-2 text-sm bg-white border rounded-md
        ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500'}
        focus:outline-none focus:ring-1
        disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed
        ${className}
      `}
      {...props}
    />
  );
});

/**
 * Select - A styled select field
 */
export const Select = React.forwardRef(({ 
  className = '', 
  children,
  error,
  ...props 
}, ref) => {
  return (
    <select
      ref={ref}
      className={`
        w-full px-3 py-2 text-sm bg-white border rounded-md appearance-none
        ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500'}
        focus:outline-none focus:ring-1
        disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed
        ${className}
      `}
      {...props}
    >
      {children}
    </select>
  );
});

/**
 * Textarea - A styled textarea field
 */
export const Textarea = React.forwardRef(({ 
  className = '', 
  error,
  ...props 
}, ref) => {
  return (
    <textarea
      ref={ref}
      className={`
        w-full px-3 py-2 text-sm bg-white border rounded-md
        ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : 'border-gray-200 focus:border-blue-500 focus:ring-blue-500'}
        focus:outline-none focus:ring-1
        disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed
        ${className}
      `}
      {...props}
    />
  );
});

/**
 * Checkbox - A styled checkbox field
 */
export const Checkbox = React.forwardRef(({ 
  label, 
  className = '',
  labelClassName = '',
  ...props 
}, ref) => {
  return (
    <div className={`flex items-center ${className}`}>
      <input
        type="checkbox"
        ref={ref}
        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        {...props}
      />
      {label && (
        <label className={`ml-2 block text-sm text-gray-700 ${labelClassName}`}>
          {label}
        </label>
      )}
    </div>
  );
});

/**
 * Radio - A styled radio field
 */
export const Radio = React.forwardRef(({ 
  label, 
  className = '',
  labelClassName = '',
  ...props 
}, ref) => {
  return (
    <div className={`flex items-center ${className}`}>
      <input
        type="radio"
        ref={ref}
        className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
        {...props}
      />
      {label && (
        <label className={`ml-2 block text-sm text-gray-700 ${labelClassName}`}>
          {label}
        </label>
      )}
    </div>
  );
});

export default Form;
