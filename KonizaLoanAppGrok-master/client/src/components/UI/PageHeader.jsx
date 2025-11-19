import React from 'react';

/**
 * PageHeader - A consistent header component for pages
 * 
 * @param {Object} props
 * @param {string} props.title - The page title
 * @param {string} props.subtitle - Optional subtitle/description
 * @param {React.ReactNode} props.actions - Optional action buttons/elements
 * @param {string} props.className - Additional classes
 */
const PageHeader = ({
  title,
  subtitle,
  actions,
  className = '',
}) => {
  return (
    <div className={`mb-6 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium text-gray-800">{title}</h1>
          {subtitle && (
            <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
          )}
        </div>
        
        {actions && (
          <div className="flex items-center space-x-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};

export default PageHeader;
