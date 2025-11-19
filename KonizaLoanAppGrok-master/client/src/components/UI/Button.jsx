import React from 'react';
import PropTypes from 'prop-types';

/**
 * Button - A standardized button component with consistent styling across the app
 * 
 * @param {Object} props
 * @param {string} props.variant - The button variant (primary, secondary, danger, success, warning, info, text)
 * @param {string} props.size - The button size (sm, md, lg)
 * @param {boolean} props.fullWidth - Whether the button should take up the full width
 * @param {boolean} props.disabled - Whether the button is disabled
 * @param {React.ReactNode} props.children - The button content
 * @param {Function} props.onClick - The click handler
 * @param {string} props.type - The button type (button, submit)
 * @param {string} props.className - Additional classes to apply
 * @param {boolean} props.outlined - Whether to use an outlined style instead of filled
 */
const Button = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  children,
  onClick,
  type = 'button',
  className = '',
  icon,
  outlined = false,
  ...props
}) => {
  // Base classes for all buttons
  const baseClasses = 'inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2';
  
  // Size classes
  const sizeClasses = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base'
  };
  
  // Variant classes - matched to client dashboard style from screenshots
  const variantClasses = {
    // Primary style (blue) - most common in the app with client dashboard styling
    primary: outlined
      ? 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus:ring-blue-300'
      : 'inline-flex items-center px-2 py-1 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500',
    
    // Secondary style (gray)
    secondary: outlined
      ? 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus:ring-gray-200'
      : 'bg-gray-50 text-gray-700 hover:bg-gray-100 focus:ring-gray-200',
    
    // Danger style (red)
    danger: outlined
      ? 'bg-white text-red-700 border border-red-300 hover:bg-red-50 focus:ring-red-300'
      : 'bg-red-50 text-red-700 hover:bg-red-100 focus:ring-red-300',
    
    // Success style (green)
    success: outlined
      ? 'bg-white text-green-700 border border-green-300 hover:bg-green-50 focus:ring-green-300'
      : 'bg-green-50 text-green-700 hover:bg-green-100 focus:ring-green-300',
    
    // Warning style (yellow)
    warning: outlined
      ? 'bg-white text-yellow-700 border border-yellow-300 hover:bg-yellow-50 focus:ring-yellow-300'
      : 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100 focus:ring-yellow-300',
    
    // Info style (indigo)
    info: outlined
      ? 'bg-white text-indigo-700 border border-indigo-300 hover:bg-indigo-50 focus:ring-indigo-300'
      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 focus:ring-indigo-300',
    
    // Text style (no background)
    text: 'bg-transparent text-blue-700 hover:bg-blue-50 hover:text-blue-800',
    
    // Action style (for dropdown actions buttons)
    action: 'inline-flex items-center px-2 py-1 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-500',
  };
  
  // Disabled classes
  const disabledClasses = disabled ? 'opacity-60 cursor-not-allowed pointer-events-none' : 'cursor-pointer';
  
  // Full width classes
  const widthClasses = fullWidth ? 'w-full' : '';
  
  // Icon styles
  const iconStyles = icon ? 'gap-2' : '';
  
  return (
    <button
      type={type}
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${widthClasses} ${disabledClasses} ${iconStyles} ${className}`}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      {...props}
    >
      {icon && <span className="mr-1">{icon}</span>}
      {children}
    </button>
  );
};

Button.propTypes = {
  variant: PropTypes.oneOf(['primary', 'secondary', 'danger', 'success', 'warning', 'info', 'text', 'action']),
  size: PropTypes.oneOf(['sm', 'md', 'lg']),
  fullWidth: PropTypes.bool,
  disabled: PropTypes.bool,
  children: PropTypes.node,
  onClick: PropTypes.func,
  type: PropTypes.oneOf(['button', 'submit', 'reset']),
  className: PropTypes.string,
  icon: PropTypes.node,
  outlined: PropTypes.bool,
};

export default Button;
