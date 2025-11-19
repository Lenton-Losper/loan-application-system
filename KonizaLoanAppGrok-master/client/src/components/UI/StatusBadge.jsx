import React from 'react';

/**
 * StatusBadge - A reusable component for displaying status badges with consistent styling
 * 
 * @param {Object} props
 * @param {string} props.status - The status to display
 * @param {string} props.className - Additional classes to apply to the badge
 */
const StatusBadge = ({ status, className = '', size = 'default' }) => {
  // Determine background and text colors based on status
  const getStatusClasses = () => {
    const statusLower = status?.toLowerCase() || '';
    
    if (statusLower.includes('approved')) {
      return 'text-green-600 border-green-200 bg-green-50';
    }
    else if (statusLower.includes('rejected') || statusLower.includes('failed')) {
      return 'text-red-600 border-red-200 bg-red-50';
    }
    else if (statusLower.includes('outstanding') || statusLower.includes('warning')) {
      return 'text-yellow-600 border-yellow-200 bg-yellow-50';
    }
    else if (statusLower.includes('awaiting') || statusLower.includes('staff')) {
      return 'text-purple-600 border-purple-200 bg-purple-50';
    }
    else if (statusLower.includes('paid') || statusLower.includes('complete')) {
      return 'text-gray-600 border-gray-200 bg-gray-50';
    }
    else if (statusLower.includes('pending') || statusLower.includes('processing')) {
      return 'text-blue-600 border-blue-200 bg-blue-50';
    }
    else if (statusLower.includes('active')) {
      return 'text-green-600 border-green-200 bg-green-50';
    }
    else if (statusLower.includes('inactive')) {
      return 'text-red-600 border-red-200 bg-red-50';
    }
    
    // Default
    return 'text-gray-600 border-gray-200 bg-gray-50';
  };

  const sizeClasses = size === 'small' 
    ? 'px-1.5 py-0.5 text-xs'
    : size === 'large'
    ? 'px-3 py-1 text-sm'
    : 'px-2 py-0.5 text-xs';

  return (
    <span className={`inline-flex items-center rounded-md border ${sizeClasses} ${getStatusClasses()} ${className}`}>
      {status || 'Unknown'}
    </span>
  );
};

export default StatusBadge;
