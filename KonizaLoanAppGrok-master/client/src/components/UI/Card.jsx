import React from 'react';

/**
 * Card - A reusable minimalist card component
 * 
 * @param {Object} props
 * @param {React.ReactNode} props.children - Card content
 * @param {string} props.title - Card title (optional)
 * @param {React.ReactNode} props.icon - Icon to display next to title (optional)
 * @param {boolean} props.noPadding - Whether to remove padding from the card
 * @param {boolean} props.flat - Whether to remove shadow from the card
 * @param {string} props.className - Additional classes to apply
 */
const Card = ({
  children,
  title,
  icon,
  actions,
  noPadding = false,
  flat = false,
  className = '',
}) => {
  return (
    <div 
      className={`bg-white rounded-lg ${!flat ? 'shadow-sm' : ''} border border-gray-100 ${className}`}
    >
      {title && (
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center">
            {icon && <span className="mr-2">{icon}</span>}
            <h3 className="text-sm font-medium text-gray-800">{title}</h3>
          </div>
          {actions && (
            <div className="flex space-x-2">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>
        {children}
      </div>
    </div>
  );
};

/**
 * CardSection - A section within a card with optional title and border
 */
export const CardSection = ({
  title,
  icon,
  children,
  noPadding = false,
  className = '',
  borderTop = false,
  borderBottom = false,
}) => {
  return (
    <div 
      className={`
        ${borderTop ? 'border-t border-gray-100' : ''}
        ${borderBottom ? 'border-b border-gray-100' : ''}
        ${className}
      `}
    >
      {title && (
        <div className="flex items-center px-5 py-3">
          {icon && <span className="mr-2">{icon}</span>}
          <h4 className="text-xs font-medium text-gray-600">{title}</h4>
        </div>
      )}
      <div className={noPadding ? '' : 'px-5 py-3'}>
        {children}
      </div>
    </div>
  );
};

export default Card;
