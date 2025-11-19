const express = require('express');
const router = express.Router();
const { authenticate, restrictTo } = require('../middleware/auth');
const auditTrail = require('../middleware/audit');
const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { sendMail, sendTemplateEmail } = require('../utils/mailer');
const { welcomeTemplate, accountNotificationTemplate } = require('../utils/emailTemplates');

// Multer storage and PDF filter for ID file (use in-memory storage; avoid disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'identificationFile' && file.mimetype !== 'application/pdf') {
      return cb(new Error('Identification file must be a PDF'));
    }
    cb(null, true);
  }
});

// Onboard new client (normalized schema, split names and gender)
router.post(
  '/',
  authenticate,
  upload.fields([
    { name: 'identificationFile', maxCount: 1 },
    { name: 'payslipFile', maxCount: 1 },
    { name: 'bankStatementFile', maxCount: 1 },
    { name: 'whatsAppPhotoFile', maxCount: 1 },
    { name: 'proofOfResidenceFile', maxCount: 1 },
  ]),
  async (req, res) => {
    const {
      first_name,
      middle_name,
      last_name,
      gender,
      id_passport_no,
  postal_address,
  // structured address
  erf_no,
  street_name,
  suburb,
  city,
  country,
  residential_address,
      phone_number,
      marital_status,
      occupation,
      employer_name,
      employer_phone,
      employer_address,
      payslip_number,
      bank_name,
      branch_code,
      account_number,
      account_type,
      email,
    } = req.body;
    const files = req.files;

    try {
      // Find or create user for client
      let userResult = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
      let userId;
      // If we create a new user, we'll capture the generated password so we can email it
      let createdPassword = null;
      if (userResult.rows.length === 0) {
        // Generate a secure random password with a mix of characters
        createdPassword = Math.random().toString(36).slice(-6) + 
                         Math.random().toString(36).slice(-6).toUpperCase() + 
                         Math.floor(Math.random() * 10) + 
                         "!";
        
        // Hash the password for database storage
        const hashedPassword = await bcrypt.hash(createdPassword, 10);
        
        const clientRoleId = 3; // Client role ID
        
        const newUser = await pool.query(
          'INSERT INTO users (email, password, role_id, is_active, must_change_password) VALUES ($1,$2,$3,true,true) RETURNING id',
          [email, hashedPassword, clientRoleId]
        );
        userId = newUser.rows[0].id;
        
        console.log(`Created new user account for ${email} with auto-generated password`);
      } else {
        userId = userResult.rows[0].id;
      }

      // Check if client_personal_info already exists for this user
      const personalExists = await pool.query(
        'SELECT id FROM client_personal_info WHERE user_id = $1',
        [userId]
      );
      if (personalExists.rows.length > 0) {
        return res.status(400).json({ error: 'Client already exists for this user/email.' });
      }

      // Compose legacy residential_address from structured parts if not provided
      const composedAddress = (residential_address && residential_address.trim()) ? residential_address : [
        erf_no ? `ERF ${erf_no}` : '',
        street_name || '',
        suburb || '',
        city || '',
        country || ''
      ].filter(Boolean).join(', ');

      // Insert personal info (split names and gender)
      const personalResult = await pool.query(
        `INSERT INTO client_personal_info (
           user_id, first_name, middle_name, last_name, gender,
           id_passport_no, postal_address, erf_no, street_name, suburb, city, country, residential_address,
           phone_number, marital_status, email, is_active
         ) VALUES (
           $1,$2,$3,$4,$5,
           $6,$7,$8,$9,$10,$11,$12,$13,
           $14,$15,$16,true
         ) RETURNING id`,
        [
          userId,
          first_name,
          middle_name,
          last_name,
          gender,
          id_passport_no,
          postal_address,
          erf_no || null,
          street_name || null,
          suburb || null,
          city || null,
          country || null,
          composedAddress,
          phone_number,
          marital_status,
          email,
        ]
      );
      const clientId = personalResult.rows[0].id;

      // Insert occupation info
      await pool.query(
        `INSERT INTO client_occupation_info (
           client_id, occupation, employer_name,
           employer_phone, employer_address,
           payslip_number, is_active
         ) VALUES ($1,$2,$3,$4,$5,$6,true)`,
        [clientId, occupation, employer_name, employer_phone, employer_address, payslip_number]
      );

      // Insert bank info
      await pool.query(
        `INSERT INTO client_bank_info (
           client_id, bank_name, branch_code,
           account_number, account_type, is_active
         ) VALUES ($1,$2,$3,$4,$5,true)`,
        [clientId, bank_name, branch_code, account_number, account_type]
      );

      // Insert documents (safe check for files)
      const documentTypes = [
        { key: 'identificationFile', type: 'Identification' },
        { key: 'payslipFile', type: 'Payslip' },
        { key: 'bankStatementFile', type: 'Bank Statement' },
        { key: 'whatsAppPhotoFile', type: 'Online Client Photo' },
        { key: 'proofOfResidenceFile', type: 'Proof Of Residence' },
      ];
      if (files && typeof files === 'object') {
        for (const doc of documentTypes) {
          if (files[doc.key]) {
            const fileObj = files[doc.key][0];
            if (doc.key === 'identificationFile' && fileObj.mimetype !== 'application/pdf') {
              return res.status(400).json({ error: 'Identification file must be a PDF.' });
            }
            // For in-memory storage, do not write to disk. Persist original file name and, for ID, the binary data.
            const fileName = fileObj.originalname;
            if (doc.key === 'identificationFile') {
              await pool.query(
                'INSERT INTO documents (client_id, document_type, file_path, file_data) VALUES ($1,$2,$3,$4)',
                [clientId, doc.type, fileName, fileObj.buffer]
              );
            } else {
              // For Proof Of Residence, store binary for viewing/downloading; others keep metadata only
              if (doc.key === 'proofOfResidenceFile') {
                await pool.query(
                  'INSERT INTO documents (client_id, document_type, file_path, file_data) VALUES ($1,$2,$3,$4)',
                  [clientId, doc.type, fileName, fileObj.buffer]
                );
              } else {
                await pool.query(
                  'INSERT INTO documents (client_id, document_type, file_path) VALUES ($1,$2,$3)',
                  [clientId, doc.type, fileName]
                );
                if (doc.type === 'Online Client Photo') {
                  console.log(`Inserted onboarding document for client ${clientId}: type='Online Client Photo', file='${fileName}'`);
                }
              }
            }
          }
        }
      }

      req.audit = {
        userId: req.user.id,
        action: 'Client Onboarded',
        entityType: 'Client',
        entityId: clientId,
        details: {},
      };
      // Fire-and-forget: send welcome email with login credentials (do not block response)
      (async () => {
        try {
          const clientUrl = process.env.CLIENT_URL || process.env.APP_URL || 'http://localhost:3000';
          const loginUrl = `${clientUrl.replace(/\/$/, '')}/login`;
          
          // Format client name properly for email
          const clientName = `${first_name || ''} ${last_name || ''}`.trim();
          
          // If this is a new user with generated password, send account creation email
          if (createdPassword) {
            const { getCompanyDetails } = require('../utils/logoHelper');
            const company = await getCompanyDetails();
            // Use our beautiful account notification template
            const emailContent = await accountNotificationTemplate({
              name: clientName,
              email: email,
              action: 'account_created',
              // Using email as the login credential, no need for separate username
              password: createdPassword, // Send the plain text password in the email
              additionalInfo: `Welcome to ${company.company_name}! You can now access our platform to apply for loans and manage your financial needs. Use your email address to log in.`
            });
            
            await sendMail({
              to: email,
              subject: emailContent.subject,
              html: emailContent.html,
              text: emailContent.text
            });
          } else {
            // For existing users, just send a welcome template
            await sendTemplateEmail({
              to: email,
              templateFn: welcomeTemplate,
              templateData: { 
                name: clientName,
                email: email,
                loginUrl
              }
            });
          }
          
          console.log(`Welcome email queued for ${email}`);
        } catch (err) {
          console.error('Failed to send welcome email to', email, err && err.message ? err.message : err);
        }
      })();

      auditTrail(req, res, () => {
        res.status(201).json({ message: 'Client onboarded', clientId });
      });
    } catch (error) {
      if (error.code === '23505' && error.constraint === 'client_personal_info_user_id_key') {
        return res.status(400).json({ error: 'Client already exists for this user/email.' });
      }
      if (error.message && error.message.includes('Identification file must be a PDF')) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Error onboarding client:', error);
      res.status(500).json({ error: 'Failed to onboard client' });
    }
  }
);

// Update client info (split names and gender)
router.put('/:id', authenticate, restrictTo('ManageClients'), async (req, res) => {
  try {
    const clientId = req.params.id;
    const {
      first_name,
      middle_name,
      last_name,
      gender,
      id_passport_no,
      postal_address,
      erf_no,
      street_name,
      suburb,
      city,
      country,
      residential_address,
      phone_number,
      marital_status,
      email,
    } = req.body;

    // IMPORTANT: update personal_info table
    const composedUpdateAddress = (residential_address && residential_address.trim()) ? residential_address : [
      erf_no ? `ERF ${erf_no}` : '',
      street_name || '',
      suburb || '',
      city || '',
      country || ''
    ].filter(Boolean).join(', ');

    await pool.query(
      `UPDATE client_personal_info SET
         first_name=$1, middle_name=$2, last_name=$3, gender=$4,
         id_passport_no=$5, postal_address=$6, erf_no=$7, street_name=$8, suburb=$9, city=$10, country=$11, residential_address=$12,
         phone_number=$13, marital_status=$14, email=$15
       WHERE id=$16`,
      [
        first_name,
        middle_name,
        last_name,
        gender,
        id_passport_no,
        postal_address,
        erf_no || null,
        street_name || null,
        suburb || null,
        city || null,
        country || null,
        composedUpdateAddress,
        phone_number,
        marital_status,
        email,
        clientId,
      ]
    );

    // Keep users.email in sync when personal email changes
    if (email) {
      try {
        const r = await pool.query('SELECT user_id, email FROM client_personal_info WHERE id=$1', [clientId]);
        if (r.rows.length) {
          const userId = r.rows[0].user_id;
          const currentEmail = r.rows[0].email;
          // Update user email if different
          await pool.query('UPDATE users SET email=$1, updated_at = CURRENT_TIMESTAMP WHERE id=$2', [email, userId]);
          // Note: we do not change username since email is the login id
        }
      } catch (e) {
        console.warn('Failed to sync users.email for client', clientId, e.message);
      }
    }

    req.audit = { userId: req.user.id, action: 'Client Personal Info Updated', entityType: 'Client', entityId: clientId, details: { first_name, middle_name, last_name, email } };
    auditTrail(req, res, () => {
      res.json({ message: 'Client personal info updated successfully' });
    });
  } catch (error) {
    console.error('Error updating client:', error);
    res.status(500).json({ error: 'Failed to update client' });
  }
});

// Update occupation info for client (active record only)
router.put('/:id/occupation', authenticate, restrictTo('ManageClients'), async (req, res) => {
  const clientId = req.params.id;
  const { occupation, employer_name, employer_phone, employer_address, payslip_number } = req.body;
  try {
    const result = await pool.query(
      `UPDATE client_occupation_info SET
         occupation=$1, employer_name=$2,
         employer_phone=$3, employer_address=$4,
         payslip_number=$5
       WHERE client_id=$6 AND is_active=true`,
      [occupation, employer_name, employer_phone, employer_address, payslip_number, clientId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Active occupation info not found.' });
    }
    req.audit = { userId: req.user.id, action: 'Occupation Updated', entityType: 'Client', entityId: clientId, details: { occupation, employer_name } };
    auditTrail(req, res, () => {
      res.json({ message: 'Occupation info updated successfully' });
    });
  } catch (error) {
    console.error('Error updating occupation info:', error);
    res.status(500).json({ error: 'Failed to update occupation info' });
  }
});

// Update bank info for client (active record only)
router.put('/:id/bank', authenticate, restrictTo('ManageClients'), async (req, res) => {
  const clientId = req.params.id;
  const { bank_name, branch_code, account_number, account_type } = req.body;
  try {
    const result = await pool.query(
      `UPDATE client_bank_info SET
         bank_name=$1, branch_code=$2,
         account_number=$3, account_type=$4
       WHERE client_id=$5 AND is_active=true`,
      [bank_name, branch_code, account_number, account_type, clientId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Active bank info not found.' });
    }
    req.audit = { userId: req.user.id, action: 'Bank Info Updated', entityType: 'Client', entityId: clientId, details: { bank_name, account_number } };
    auditTrail(req, res, () => {
      res.json({ message: 'Bank info updated successfully' });
    });
  } catch (error) {
    console.error('Error updating bank info:', error);
    res.status(500).json({ error: 'Failed to update bank info' });
  }
});

// Update ID file for client - UPDATE instead of INSERT
router.put('/:id/update-id', authenticate, restrictTo('ManageClients'), upload.fields([
  { name: 'identificationFile', maxCount: 1 },
  { name: 'proofOfResidenceFile', maxCount: 1 }
]), async (req, res) => {
  try {
    const clientId = req.params.id;
    
    // Extract personal info from request body
    const {
      first_name,
      middle_name,
      last_name,
      gender,
      id_passport_no,
      postal_address,
      erf_no,
      street_name,
      suburb,
      city,
      country,
      residential_address,
      phone_number,
      marital_status,
      email,
    } = req.body;

    // Update personal information 
    const composedUpdateAddress2 = (residential_address && residential_address.trim()) ? residential_address : [
      erf_no ? `ERF ${erf_no}` : '',
      street_name || '',
      suburb || '',
      city || '',
      country || ''
    ].filter(Boolean).join(', ');

    await pool.query(
      `UPDATE client_personal_info SET
         first_name=$1, middle_name=$2, last_name=$3, gender=$4,
         id_passport_no=$5, postal_address=$6, erf_no=$7, street_name=$8, suburb=$9, city=$10, country=$11, residential_address=$12,
         phone_number=$13, marital_status=$14, email=$15
       WHERE id=$16`,
      [
        first_name,
        middle_name,
        last_name,
        gender,
        id_passport_no,
        postal_address,
        erf_no || null,
        street_name || null,
        suburb || null,
        city || null,
        country || null,
        composedUpdateAddress2,
        phone_number,
        marital_status,
        email,
        clientId,
      ]
    );

    // Keep users.email in sync when personal email changes
    if (email) {
      try {
        const r = await pool.query('SELECT user_id FROM client_personal_info WHERE id=$1', [clientId]);
        if (r.rows.length) {
          const userId = r.rows[0].user_id;
          await pool.query('UPDATE users SET email=$1, updated_at = CURRENT_TIMESTAMP WHERE id=$2', [email, userId]);
        }
      } catch (e) {
        console.warn('Failed to sync users.email for client', clientId, e.message);
      }
    }

    // If new files were uploaded, update the existing document(s) or add new ones
    const idFiles = req.files?.identificationFile;
    const porFiles = req.files?.proofOfResidenceFile;

    if (idFiles && idFiles[0]) {
      const idFile = idFiles[0];
      if (idFile.mimetype !== 'application/pdf') {
        return res.status(400).json({ error: 'Identification file must be a PDF.' });
      }
      // Use original filename and in-memory buffer; avoid writing to disk
      const filePath = idFile.originalname;
      const fileBuffer = idFile.buffer;
      
      // Check if an identification document already exists for this client
      const existingDoc = await pool.query(
        'SELECT id FROM documents WHERE client_id = $1 AND document_type = $2 ORDER BY uploaded_at DESC LIMIT 1',
        [clientId, 'Identification']
      );
      
      if (existingDoc.rows.length > 0) {
        // Update existing document
        await pool.query(
          'UPDATE documents SET file_path = $1, file_data = $2, uploaded_at = NOW() WHERE id = $3',
          [filePath, fileBuffer, existingDoc.rows[0].id]
        );
        // Audit: ID file updated
        req.audit = { userId: req.user.id, action: 'Client ID Updated', entityType: 'Client', entityId: clientId, details: { documentId: existingDoc.rows[0].id, filePath } };
        auditTrail(req, res, () => {});
      } else {
        // Insert new document only if no existing document
        await pool.query(
          'INSERT INTO documents (client_id, document_type, file_path, file_data) VALUES ($1, $2, $3, $4)',
          [clientId, 'Identification', filePath, fileBuffer]
        );
        req.audit = { userId: req.user.id, action: 'Client ID Uploaded', entityType: 'Client', entityId: clientId, details: { filePath } };
        auditTrail(req, res, () => {});
      }
      
    }

    if (porFiles && porFiles[0]) {
      const porFile = porFiles[0];
      const porFilePath = porFile.originalname;
      const porBuffer = porFile.buffer;
      const existingPor = await pool.query(
        'SELECT id FROM documents WHERE client_id = $1 AND document_type = $2 ORDER BY uploaded_at DESC LIMIT 1',
        [clientId, 'Proof Of Residence']
      );
      if (existingPor.rows.length > 0) {
        await pool.query(
          'UPDATE documents SET file_path = $1, file_data = $2, uploaded_at = NOW() WHERE id = $3',
          [porFilePath, porBuffer, existingPor.rows[0].id]
        );
        req.audit = { userId: req.user.id, action: 'Proof Of Residence Updated', entityType: 'Client', entityId: clientId, details: { documentId: existingPor.rows[0].id, filePath: porFilePath } };
        auditTrail(req, res, () => {});
      } else {
        await pool.query(
          'INSERT INTO documents (client_id, document_type, file_path, file_data) VALUES ($1, $2, $3, $4)',
          [clientId, 'Proof Of Residence', porFilePath, porBuffer]
        );
        req.audit = { userId: req.user.id, action: 'Proof Of Residence Uploaded', entityType: 'Client', entityId: clientId, details: { filePath: porFilePath } };
        auditTrail(req, res, () => {});
      }
    }

    // Compose response message based on what was updated
    const updatedDocs = [];
    if (idFiles && idFiles[0]) updatedDocs.push('ID');
    if (porFiles && porFiles[0]) updatedDocs.push('Proof Of Residence');
    const filesMsg = updatedDocs.length ? ` and ${updatedDocs.join(' & ')} file${updatedDocs.length>1?'s':''} updated` : '';
    req.audit = { userId: req.user.id, action: `Client Personal Info${filesMsg ? ' + Files' : ''} Updated`, entityType: 'Client', entityId: clientId, details: { email } };
    auditTrail(req, res, () => {
      res.json({ message: `Personal info updated successfully${filesMsg}` });
    });
  } catch (error) {
    console.error('Error updating personal info:', error);
    res.status(500).json({ error: 'Failed to update personal info' });
  }
});

// Add new occupation info and deactivate old
router.post('/:id/occupation', authenticate, restrictTo('ManageClients'), async (req, res) => {
  const clientId = req.params.id;
  const { occupation, employer_name, employer_phone, employer_address, payslip_number } = req.body;
  try {
    await pool.query(
      'UPDATE client_occupation_info SET is_active=false WHERE client_id=$1 AND is_active=true',
      [clientId]
    );
    await pool.query(
      `INSERT INTO client_occupation_info (
         client_id, occupation, employer_name,
         employer_phone, employer_address,
         payslip_number, is_active
       ) VALUES ($1,$2,$3,$4,$5,$6,true)`,
      [clientId, occupation, employer_name, employer_phone, employer_address, payslip_number]
    );
    req.audit = { userId: req.user.id, action: 'Occupation Added', entityType: 'Client', entityId: clientId, details: { occupation } };
    auditTrail(req, res, () => {
      res.json({ message: 'New occupation info added and old deactivated.' });
    });
  } catch (error) {
    console.error('Error adding occupation info:', error);
    res.status(500).json({ error: 'Failed to add occupation info' });
  }
});

// Add new bank info and deactivate old
router.post('/:id/bank', authenticate, restrictTo('ManageClients'), async (req, res) => {
  const clientId = req.params.id;
  const { bank_name, branch_code, account_number, account_type } = req.body;
  try {
    await pool.query(
      'UPDATE client_bank_info SET is_active=false WHERE client_id=$1 AND is_active=true',
      [clientId]
    );
    await pool.query(
      `INSERT INTO client_bank_info (
         client_id, bank_name, branch_code,
         account_number, account_type, is_active
       ) VALUES ($1,$2,$3,$4,$5,true)`,
      [clientId, bank_name, branch_code, account_number, account_type]
    );
    req.audit = { userId: req.user.id, action: 'Bank Info Added', entityType: 'Client', entityId: clientId, details: { bank_name, account_number } };
    auditTrail(req, res, () => {
      res.json({ message: 'New bank info added and old deactivated.' });
    });
  } catch (error) {
    console.error('Error adding bank info:', error);
    res.status(500).json({ error: 'Failed to add bank info' });
  }
});

// Get all clients
router.get('/', authenticate, async (req, res) => {
  try {
    // Allow access if user has ManageClients OR ManageLoans permission
    const hasPermission = req.user.permissions.includes('ManageClients') || 
                         req.user.permissions.includes('ManageLoans');
    
    if (!hasPermission) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const personalRows = await pool.query(
      'SELECT * FROM client_personal_info ORDER BY created_at DESC'
    );
    
    const clients = await Promise.all(
      personalRows.rows.map(async (personal) => {
        // Construct full name from first_name, middle_name, last_name
        const fullName = [personal.first_name, personal.middle_name, personal.last_name]
          .filter(name => name) // Remove null/undefined values
          .join(' ');
        
        // Add full_name to personal object
        personal.full_name = fullName;
        
        const occ = await pool.query(
          'SELECT * FROM client_occupation_info WHERE client_id=$1 AND is_active=true',
          [personal.id]
        );
        const bank = await pool.query(
          'SELECT * FROM client_bank_info WHERE client_id=$1 AND is_active=true',
          [personal.id]
        );
        // Get latest document per type for client
        const docs = await pool.query(
          `SELECT DISTINCT ON (document_type) *
           FROM documents
           WHERE client_id=$1
           ORDER BY document_type, uploaded_at DESC`,
          [personal.id]
        );

        // Compute non-final loan presence to avoid N+1 HTTP calls from client
        let loanStatusMessage = null;
        try {
          const ls = await pool.query(
            `SELECT COUNT(1) AS cnt FROM loans WHERE client_id = $1 AND status NOT IN ('Paid Off','Rejected','Cancelled')`,
            [personal.id]
          );
          const hasNonFinal = Number(ls.rows?.[0]?.cnt || 0) > 0;
          loanStatusMessage = hasNonFinal ? 'Client has loans that are not Paid Off, Rejected or Cancelled.' : null;
        } catch (e) {
          loanStatusMessage = 'Failed to check loan status.';
        }
        return {
          personal_info: personal,
          occupation_info: occ.rows[0] || {},
          bank_info: bank.rows[0] || {},
          documents: docs.rows || [],
          loanStatusMessage,
        };
      })
    );
    res.json(clients);
  } catch (error) {
    console.error('Error fetching clients:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get my profile
router.get('/my-profile', authenticate, async (req, res) => {
  try {
    const p = await pool.query(
      'SELECT * FROM client_personal_info WHERE user_id=$1',
      [req.user.id]
    );
    if (!p.rows.length) return res.status(404).json({ error: 'Profile not found' });
    
    const personalInfo = p.rows[0];
    const clientId = personalInfo.id;
    
    // Construct full name from first_name, middle_name, last_name
    const fullName = [personalInfo.first_name, personalInfo.middle_name, personalInfo.last_name]
      .filter(name => name) // Remove null/undefined values
      .join(' ');
    
    // Add full_name to personal_info object
    personalInfo.full_name = fullName;
    
    const [occ, bank, docs] = await Promise.all([
      pool.query('SELECT * FROM client_occupation_info WHERE client_id=$1 AND is_active=true', [clientId]),
      pool.query('SELECT * FROM client_bank_info WHERE client_id=$1 AND is_active=true', [clientId]),
      pool.query(
        `SELECT DISTINCT ON (document_type) *
         FROM documents
         WHERE client_id=$1
         ORDER BY document_type, uploaded_at DESC`,
        [clientId]
      ),
    ]);
    
    res.json({
      personal_info: personalInfo,
      occupation_info: occ.rows[0] || {},
      bank_info: bank.rows[0] || {},
      documents: docs.rows || [],
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Clients without loans
router.get('/without-loans', authenticate, restrictTo('ManageClients'), async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT cpi.* FROM client_personal_info cpi
       LEFT JOIN loans l ON cpi.id = l.client_id
       WHERE l.id IS NULL`
    );
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch clients without loans' });
  }
});

// Deactivate client
router.put('/:id/deactivate', authenticate, restrictTo('ManageClients'), async (req, res) => {
  try {
    const r = await pool.query(
      'SELECT user_id FROM client_personal_info WHERE id=$1',
      [req.params.id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Client not found' });
    const userId = r.rows[0].user_id;
    await pool.query('UPDATE users SET is_active=false WHERE id=$1', [userId]);
    await pool.query('UPDATE client_personal_info SET is_active=false WHERE id=$1', [
      req.params.id,
    ]);
    req.audit = { userId: req.user.id, action: 'Client Deactivated', entityType: 'Client', entityId: req.params.id, details: {} };
    auditTrail(req, res, () => {
      res.json({ message: 'Client deactivated successfully' });
    });
  } catch (error) {
    console.error('Error deactivating client:', error);
    res.status(500).json({ error: 'Failed to deactivate client' });
  }
});

// Activate client
router.put('/:id/activate', authenticate, restrictTo('ManageClients'), async (req, res) => {
  try {
    const r = await pool.query(
      'SELECT user_id FROM client_personal_info WHERE id=$1',
      [req.params.id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Client not found' });
    const userId = r.rows[0].user_id;
    await pool.query('UPDATE users SET is_active=true WHERE id=$1', [userId]);
    await pool.query('UPDATE client_personal_info SET is_active=true WHERE id=$1', [
      req.params.id,
    ]);
    req.audit = { userId: req.user.id, action: 'Client Activated', entityType: 'Client', entityId: req.params.id, details: {} };
    auditTrail(req, res, () => {
      res.json({ message: 'Client activated successfully' });
    });
  } catch (error) {
    console.error('Error activating client:', error);
    res.status(500).json({ error: 'Failed to activate client' });
  }
});

// Check if client can add loan (only if all loans are Paid off)
router.get('/:id/can-add-loan', authenticate, restrictTo('ManageClients'), async (req, res) => {
  const clientId = req.params.id;
  try {
    const result = await pool.query(
      `SELECT status FROM loans WHERE client_id=$1`,
      [clientId]
    );
    if (result.rows.length === 0) {
      // No loans, can add
      return res.json({ canAdd: true });
    }
    
    // Check for both "Paid Off" and "Paid off" to handle case sensitivity
    const hasNonPaidOff = result.rows.some(row => 
      row.status !== 'Paid Off' && row.status !== 'Paid off'
    );
    
    if (hasNonPaidOff) {
      return res.json({ 
        canAdd: false, 
        message: 'Client has loans that are not Paid Off.' 
      });
    }
    res.json({ canAdd: true });
  } catch (error) {
    console.error('Error checking loan status:', error);
    res.status(500).json({ error: 'Failed to check loan status' });
  }
});

// Get loans for a specific client
router.get('/:id/loans', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get loans with repayments - corrected column names
    const loansResult = await pool.query(
      `SELECT l.*, 
       COALESCE(
         json_agg(
           json_build_object(
             'id', lrp.id,
             'amount_paid', lrp.amount_paid,
             'payment_date', lrp.payment_date,
             'created_at', lrp.created_at
           ) ORDER BY lrp.payment_date DESC
         ) FILTER (WHERE lrp.id IS NOT NULL), 
         '[]'
       ) as repayments,
       r.name AS loan_reason_name
       FROM loans l
       LEFT JOIN loan_repayments lrp ON l.id = lrp.loan_id
       LEFT JOIN loan_reasons r ON r.id = l.loan_reason_id
       WHERE l.client_id = $1
       GROUP BY l.id, r.name
       ORDER BY l.created_at DESC`,
      [id]
    );
    
    res.json(loansResult.rows);
  } catch (error) {
    console.error('Error fetching client loans:', error);
    res.status(500).json({ message: 'Error fetching client loans' });
  }
});

module.exports = router;