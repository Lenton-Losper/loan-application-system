const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

/**
 * Gets company logo files from the database
 * Returns an object with paths to SVG and PNG versions of the logo
 * Falls back to default logos if company config is not found
 */
async function getLogoFiles() {
  try {
    // Prefer DB-stored logo
    const result = await pool.query('SELECT logo_data, logo_mime FROM company_config WHERE id = 1');
    if (result.rows.length > 0 && result.rows[0].logo_data) {
      return {
        buffer: result.rows[0].logo_data,
        mime: result.rows[0].logo_mime || 'image/svg+xml'
      };
    }
  // Fallback to default file on disk (neutral placeholder if available)
  const fallback = path.join(__dirname, '../public/company-logo.svg');
    if (fs.existsSync(fallback)) {
      return { path: fallback, mime: 'image/svg+xml' };
    }
    return { buffer: null, mime: 'image/svg+xml' };
  } catch (error) {
    console.error('Error fetching logo from database:', error);
  const fallback = path.join(__dirname, '../public/company-logo.svg');
    if (fs.existsSync(fallback)) {
      return { path: fallback, mime: 'image/svg+xml' };
    }
    return { buffer: null, mime: 'image/svg+xml' };
  }
}

/**
 * Gets company details from database
 * Returns company name, address, phone, email
 * Falls back to default values if not found
 */
async function getCompanyDetails() {
  try {
    const result = await pool.query('SELECT company_name, address, phone_number, email, bank_name, branch_code, account_number, account_type FROM company_config WHERE id = 1');
    
    if (result.rows.length > 0) {
      return result.rows[0];
    }
    
    // Default company details if not found in database
    return {
      company_name: 'Your Company',
      address: '',
      phone_number: '',
      email: '',
      bank_name: null,
      branch_code: null,
      account_number: null,
      account_type: null
    };
  } catch (error) {
    console.error('Error fetching company details:', error);
    return {
      company_name: 'Your Company',
      address: '',
      phone_number: '',
      email: '',
      bank_name: null,
      branch_code: null,
      account_number: null,
      account_type: null
    };
  }
}

module.exports = { getLogoFiles, getCompanyDetails };
