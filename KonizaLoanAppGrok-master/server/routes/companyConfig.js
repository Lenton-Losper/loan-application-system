const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Multer memory storage for DB persistence of logo
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|svg/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) return cb(null, true);
    cb(new Error('Only image files are allowed!'));
  }
});

// Get company configuration
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM company_config WHERE id = 1');
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Company configuration not found' });
    }
    const row = result.rows[0];
    // Exclude large logo_data from this endpoint for performance; client will fetch via /logo
    const { logo_data, ...rest } = row;
    res.json(rest);
  } catch (error) {
    console.error('Error fetching company config:', error);
    res.status(500).json({ error: 'Failed to fetch company configuration' });
  }
});

// Stream company logo from DB
router.get('/logo', async (req, res) => {
  try {
    const result = await pool.query('SELECT logo_data, logo_mime, logo_filename FROM company_config WHERE id = 1');
    if (!result.rows.length || !result.rows[0].logo_data) {
      return res.status(404).send('Logo not found');
    }
    const { logo_data, logo_mime, logo_filename } = result.rows[0];
    if (logo_mime) res.setHeader('Content-Type', logo_mime);
    if (logo_filename) res.setHeader('Content-Disposition', `inline; filename="${logo_filename}"`);
    return res.send(logo_data);
  } catch (err) {
    console.error('Error streaming logo:', err);
    res.status(500).send('Failed to load logo');
  }
});

// Update company configuration
router.put('/', authenticate, restrictTo('ManageConfig','CompanyConfig'), upload.single('logo'), async (req, res) => {
  const { companyName, address, phoneNumber, email, bank_name, branch_code, account_number, account_type } = req.body;
  
  try {
    // Validate required fields (all mandatory except logo)
    const missing = [];
    if (!companyName || !String(companyName).trim()) missing.push('companyName');
    if (!address || !String(address).trim()) missing.push('address');
    if (!phoneNumber || !String(phoneNumber).trim()) missing.push('phoneNumber');
    if (!email || !String(email).trim()) missing.push('email');
    if (!bank_name || !String(bank_name).trim()) missing.push('bank_name');
    if (!branch_code || !String(branch_code).trim()) missing.push('branch_code');
    if (!account_number || !String(account_number).trim()) missing.push('account_number');
    if (!account_type || !String(account_type).trim()) missing.push('account_type');
    if (missing.length) {
      return res.status(400).json({ error: `Missing required fields: ${missing.join(', ')}` });
    }

    let logoPath = null;
    
    // If a new logo was uploaded, capture into DB fields
    let logoData = null, logoMime = null, logoFilename = null;
    if (req.file) {
      logoData = req.file.buffer;
      logoMime = req.file.mimetype;
      logoFilename = req.file.originalname;
    }
    
    const updateQuery = (req.file)
      ? `UPDATE company_config
           SET company_name = $1,
               address = $2,
               phone_number = $3,
               email = $4,
               bank_name = $5,
               branch_code = $6,
               account_number = $7,
               account_type = $8,
               logo_data = $9,
               logo_mime = $10,
               logo_filename = $11,
               updated_at = CURRENT_TIMESTAMP
         WHERE id = 1 RETURNING *`
      : `UPDATE company_config
           SET company_name = $1,
               address = $2,
               phone_number = $3,
               email = $4,
               bank_name = $5,
               branch_code = $6,
               account_number = $7,
               account_type = $8,
               updated_at = CURRENT_TIMESTAMP
         WHERE id = 1 RETURNING *`;
    
    const values = (req.file)
      ? [companyName, address, phoneNumber, email, bank_name || null, branch_code || null, account_number || null, account_type || null, logoData, logoMime, logoFilename]
      : [companyName, address, phoneNumber, email, bank_name || null, branch_code || null, account_number || null, account_type || null];
    
    const result = await pool.query(updateQuery, values);
    
    if (result.rows.length === 0) {
      // If no row was updated, create new config
    const insertQuery = (req.file)
      ? `INSERT INTO company_config (id, company_name, address, phone_number, email, bank_name, branch_code, account_number, account_type, logo_data, logo_mime, logo_filename)
        VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`
      : `INSERT INTO company_config (id, company_name, address, phone_number, email, bank_name, branch_code, account_number, account_type)
        VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`;
      
      const insertResult = await pool.query(insertQuery, values);
      res.status(201).json(insertResult.rows[0]);
    } else {
      res.json(result.rows[0]);
    }
  } catch (error) {
    console.error('Error updating company config:', error);
    res.status(500).json({ error: 'Failed to update company configuration' });
  }
});

module.exports = router;
