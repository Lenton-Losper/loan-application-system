/**
 * Format date to DD/MM/YYYY format
 * @param {Date|string} dateInput - Date object or date string
 * @returns {string} - Formatted date string in DD/MM/YYYY format or '-' if invalid
 */
export const formatDateDMY = (dateInput) => {
  if (!dateInput) return '-';
  
  try {
    const date = new Date(dateInput);
    
    
    // Check for invalid date
    if (isNaN(date.getTime())) return '-';
    
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    
    return `${day}/${month}/${year}`;
  } catch (error) {
    console.error('Error formatting date:', error);
    return '-';
  }
};

/**
 * Format date to locale string (for backward compatibility)
 * @param {Date|string} dateInput - Date object or date string
 * @returns {string} - Formatted date string using locale format or '-' if invalid
 */
export const formatDateLocale = (dateInput) => {
  if (!dateInput) return '-';
  
  try {
    const date = new Date(dateInput);
    
    // Check for invalid date
    if (isNaN(date.getTime())) return '-';
    
    return date.toLocaleDateString();
  } catch (error) {
    console.error('Error formatting date:', error);
    return '-';
  }
};
