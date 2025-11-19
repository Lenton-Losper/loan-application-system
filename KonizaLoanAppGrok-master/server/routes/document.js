const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, restrictTo } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');

// Use memory storage for multer
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and image files are allowed!'));
    }
  }
});


// Serve PDF templates
router.get('/templates/:filename', authenticate, (req, res) => {
  const { filename } = req.params;
  const templatePath = path.join(__dirname, '../templates', filename);
  
  if (fs.existsSync(templatePath)) {
    res.sendFile(templatePath);
  } else {
    res.status(404).json({ error: 'Template not found' });
  }
});

// Document upload endpoint for signed contracts
const auditTrail = require('../middleware/audit');
router.post('/upload', authenticate, upload.single('contract'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { loan_id, client_id, document_type } = req.body;

    if (!client_id || !document_type) {
      return res.status(400).json({ error: 'Missing required fields: client_id and document_type are required' });
    }

    // Normalize incoming document_type to canonical values accepted by DB check constraint
    const normalizeType = (s) => {
      const t = String(s || '').toLowerCase();
      if (t === 'proof of residence' || t === 'proof of address' || t === 'por') return 'Proof Of Residence';
      if (t === 'identification' || t === 'id' || t.includes('identification')) return 'Identification';
      if (t === 'online client photo' || t === 'photo' || t === 'client photo') return 'Online Client Photo';
      if (t === 'signed contract' || t.includes('contract') || t.includes('agreement')) return 'Signed Contract';
      if (t === 'bank statement' || t.includes('statement')) return 'Bank Statement';
      if (t === 'payslip' || t === 'pay slip') return 'Payslip';
      return s;
    };
    const canonicalType = normalizeType(document_type);

    // Access control: clients can upload only to their own profile; staff must have privileges
    const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
    const isClient = perms.includes('SignDocuments') || perms.includes('ViewProfile');
    if (isClient) {
      const me = await pool.query('SELECT id FROM client_personal_info WHERE user_id = $1', [req.user.id]);
      const myClientId = me.rows?.[0]?.id;
      if (!myClientId || Number(myClientId) !== Number(client_id)) {
        return res.status(403).json({ error: 'Access denied' });
      }
    } else if (!(perms.includes('ManageLoans') || perms.includes('ManageClients'))) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Save file buffer to database
    const fileData = req.file.buffer;
    const fileName = req.file.originalname;
    const mimeType = req.file.mimetype;

    // For client-level documents (like Identification), don't require loan_id
    const isClientDocument = ['Identification', 'Proof Of Residence'].includes(canonicalType);
    
    // If it's a client document, set loan_id to null
    const finalLoanId = isClientDocument ? null : loan_id;
    
    if (!isClientDocument && !loan_id) {
      return res.status(400).json({ error: 'loan_id is required for loan-specific documents' });
    }

    const existing = await pool.query(
      'SELECT id FROM documents WHERE client_id = $1 AND document_type = $2 AND ($3::int IS NULL OR loan_id = $3)',
      [client_id, canonicalType, finalLoanId]
    );

    let result;
    if (existing.rows.length > 0) {
      result = await pool.query(
        `UPDATE documents
         SET file_path = $1, file_data = $2, updated_at = NOW()
         WHERE client_id = $3 AND document_type = $4 AND ($5::int IS NULL OR loan_id = $5)
         RETURNING *`,
        [fileName, fileData, client_id, canonicalType, finalLoanId]
      );
    } else {
      result = await pool.query(
        `INSERT INTO documents (loan_id, client_id, document_type, file_path, file_data)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [finalLoanId, client_id, canonicalType, fileName, fileData]
      );
    }

    // Add audit entry for upload
    try {
      req.audit = {
        userId: req.user?.id,
        action: 'Document Uploaded',
        entityType: 'Document',
        entityId: result.rows[0]?.id,
        details: { loan_id: finalLoanId, client_id, document_type: canonicalType, fileName }
      };
      await auditTrail(req, res, () => {});
    } catch (auditErr) {
      console.warn('Failed to write audit for document upload', auditErr?.message || auditErr);
    }

    res.json({
      message: 'Document uploaded successfully',
      document: result.rows[0]
    });

  } catch (error) {
    console.error('Error uploading document:', error);
    res.status(500).json({ error: 'Failed to upload document' });
  }
});
// Helper: enforce access control for a document row
async function enforceDocumentAccess(req, docRow) {
  // docRow should contain client_id and loan_id
  const perms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
  const isClient = perms.includes('SignDocuments') || perms.includes('ViewProfile');
  if (isClient) {
    // Resolve client's personal_info id
    const me = await pool.query('SELECT id FROM client_personal_info WHERE user_id = $1', [req.user.id]);
    const myClientId = me.rows?.[0]?.id;
    if (!myClientId || Number(myClientId) !== Number(docRow.client_id)) {
      return false;
    }
    return true;
  }
  // Staff access: allow if they have ViewLoans or ManageLoans or ManageClients
  if (perms.includes('ViewLoans') || perms.includes('ManageLoans') || perms.includes('ManageClients')) {
    return true;
  }
  return false;
}

// Endpoint to download a document by ID
router.get('/download/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT id, client_id, loan_id, file_data, file_path, document_type FROM documents WHERE id = $1', [id]);
    if (result.rows.length === 0 || !result.rows[0].file_data) {
      return res.status(404).json({ error: 'Document not found' });
    }
    // Access control
    const canAccess = await enforceDocumentAccess(req, result.rows[0]);
    if (!canAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const fileName = result.rows[0].file_path || 'document.pdf';
    const fileType = result.rows[0].document_type === 'Signed Contract' ? 'application/pdf' : 'application/octet-stream';
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Type', fileType);
    // Audit: document downloaded
    try {
      req.audit = { userId: req.user?.id, action: 'Document Downloaded', entityType: 'Document', entityId: id, details: { fileName } };
      await auditTrail(req, res, () => {});
    } catch (a) { console.warn('Audit failed for download', a); }

    res.send(result.rows[0].file_data);
  } catch (error) {
    console.error('Error downloading document:', error);
    res.status(500).json({ error: 'Failed to download document' });
  }
});

// Endpoint to view a document directly in the browser
router.get('/:id/view', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT id, client_id, loan_id, file_data, file_path, document_type FROM documents WHERE id = $1', [id]);
    
    if (result.rows.length === 0 || !result.rows[0].file_data) {
      return res.status(404).json({ error: 'Document not found' });
    }
    // Access control
    const canAccess = await enforceDocumentAccess(req, result.rows[0]);
    if (!canAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    // Determine content type based on file extension or document type
    let contentType = 'application/pdf';
    const filePath = result.rows[0].file_path;
    
    if (filePath) {
      const ext = path.extname(filePath).toLowerCase();
      if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
      else if (ext === '.png') contentType = 'image/png';
      else if (ext === '.gif') contentType = 'image/gif';
    }
    
    // Set headers for inline viewing
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', 'inline');
    // Audit: document viewed
    try {
      req.audit = { userId: req.user?.id, action: 'Document Viewed', entityType: 'Document', entityId: id, details: { document_type: result.rows[0].document_type } };
      await auditTrail(req, res, () => {});
    } catch (a) { console.warn('Audit failed for view', a); }

    res.send(result.rows[0].file_data);
  } catch (error) {
    console.error('Error viewing document:', error);
    res.status(500).json({ error: 'Failed to view document' });
  }
});

// Get identification document for a specific client
router.get('/client-id/:clientId', authenticate, async (req, res) => {
  try {
    const { clientId } = req.params;
    // Only allow if requestor can access this client's docs
    const dummyDoc = { client_id: Number(clientId) };
    const canAccess = await enforceDocumentAccess(req, dummyDoc);
    if (!canAccess) return res.status(403).json({ error: 'Access denied' });
    
    // Query for all client documents with document_type 'Identification'
    const result = await pool.query(
      "SELECT * FROM documents WHERE client_id = $1 AND document_type = 'Identification'",
      [clientId]
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching client identification:', error);
    res.status(500).json({ error: 'Failed to fetch client identification document' });
  }
});

// Get documents for a specific loan
router.get('/loan/:loanId', authenticate, async (req, res) => {
  try {
    const { loanId } = req.params;
    
    // Validate loanId
    if (!loanId || isNaN(parseInt(loanId))) {
      return res.status(400).json({ error: 'Invalid loan ID format' });
    }
    
    // Check if the loan exists first
    const loanCheck = await pool.query('SELECT id, client_id FROM loans WHERE id = $1', [loanId]);
    
    if (loanCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Loan not found' });
    }
    // Access control against the loan's owner
    const dummyDoc = { client_id: loanCheck.rows[0].client_id };
    const canAccess = await enforceDocumentAccess(req, dummyDoc);
    if (!canAccess) return res.status(403).json({ error: 'Access denied' });
    
    // Fetch documents
    const result = await pool.query(
      'SELECT * FROM documents WHERE loan_id = $1',
      [loanId]
    );
    
    // Return document metadata without file_data
    const response = {
      documents: result.rows.map(doc => {
        const { file_data, ...rest } = doc;
        return {
          ...rest,
          has_file_data: !!file_data,
          data_size: file_data ? file_data.length : 0
        };
      })
    };
    
    res.json(response);
  } catch (error) {
    console.error('Error fetching loan documents:', error);
    res.status(500).json({ error: 'Failed to fetch loan documents' });
  }
});

// Get all documents for a specific client
router.get('/client/:clientId', authenticate, async (req, res) => {
  try {
    const { clientId } = req.params;
    // Access control for client-level documents
    const dummyDoc = { client_id: Number(clientId) };
    const canAccess = await enforceDocumentAccess(req, dummyDoc);
    if (!canAccess) return res.status(403).json({ error: 'Access denied' });
    
    // Get only client-level documents (where loan_id is NULL)
    // These are documents that belong to the client as a whole, not specific loans
    const result = await pool.query(
      'SELECT * FROM documents WHERE client_id = $1 AND loan_id IS NULL',
      [clientId]
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching client documents:', error);
    res.status(500).json({ error: 'Failed to fetch client documents' });
  }
});


module.exports = router;