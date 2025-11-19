import React from 'react';

/**
 * InfoCard - A reusable component for displaying information cards with consistent styling
 * 
 * @param {Object} props
 * @param {React.ReactNode} props.icon - The icon to display
 * @param {string} props.title - The title of the card
 * @param {string} props.bgColor - Background color class (tailwind)
 * @param {string} props.textColor - Text color for the title (tailwind)
 * @param {string} props.className - Additional classes to apply to the card container
 * @param {React.ReactNode} props.children - The content of the card
 */
const InfoCard = ({
  icon,
  title,
  bgColor = 'bg-blue-50 bg-opacity-50',
  textColor = 'text-blue-800',
  className = '',
  children
}) => {
  // Extract color from textColor for border color
  const colorClass = textColor.split('-')[1]; // Extract 'blue' from 'text-blue-800'
  const borderColorClass = colorClass ? `border-${colorClass}-100` : 'border-gray-100';

  return (
    <div className={`rounded-lg p-5 shadow-sm border ${borderColorClass} ${bgColor} ${className}`}>
      <div className="flex items-center mb-4 pb-2 border-b border-opacity-50 ${borderColorClass}">
        {icon && <div className="mr-2">{icon}</div>}
        <h3 className={`text-base font-medium ${textColor}`}>{title}</h3>
      </div>
      <div className="space-y-3">
        {children}
      </div>
    </div>
  );
};

/**
 * InfoItem - A reusable component for displaying individual information items in an InfoCard
 * 
 * @param {Object} props
 * @param {string} props.label - The label for the item
 * @param {React.ReactNode} props.value - The value to display
 * @param {string} props.labelWidth - Width class for the label column (tailwind)
 */
export const InfoItem = ({ 
  label, 
  value, 
  labelWidth = 'w-full',
  valueClassName = '',
  inline = false
}) => {
  if (inline) {
    return (
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs text-gray-500">{label}</span>
        <span className={`font-medium ${valueClassName}`}>{value}</span>
      </div>
    );
  }
  
  return (
    <div className="mb-3">
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className={`${valueClassName}`}>{value}</div>
    </div>
  );
};

export default InfoCard;
