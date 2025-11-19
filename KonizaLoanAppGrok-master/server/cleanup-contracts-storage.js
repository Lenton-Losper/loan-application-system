/**
 * Script to migrate contracts from files to database storage
 * and clean up the filesystem
 */
const fs = require('fs');
const path = require('path');
const pool = require('./config/db');

async function migrateAndCleanup() {
  try {
    console.log('Starting contract migration and cleanup...');
    
    // Path to contracts directory
    const contractsDir = path.join(__dirname, 'uploads', 'contracts');
    if (!fs.existsSync(contractsDir)) {
      console.log('No contracts directory found. Nothing to migrate.');
      return;
    }
    
    // Read all contract files
    const files = fs.readdirSync(contractsDir).filter(file => file.endsWith('.pdf'));
    console.log(`Found ${files.length} contract files to process.`);
    
    for (const file of files) {
      try {
        // Extract loan ID from filename (expected format: loan_agreement_LOANID_TIMESTAMP.pdf)
        const match = file.match(/loan_agreement_(\d+)_\d+\.pdf/);
        if (!match) {
          console.log(`Skipping file with unexpected format: ${file}`);
          continue;
        }
        
        const loanId = match[1];
        console.log(`Processing contract for loan ID ${loanId}: ${file}`);
        
        // Check if document already exists in database
        const docCheck = await pool.query(
          "SELECT id, file_data FROM documents WHERE loan_id = $1 AND document_type = 'Signed Contract'",
          [loanId]
        );
        
        // Read file content
        const filePath = path.join(contractsDir, file);
        const fileData = fs.readFileSync(filePath);
        
        if (docCheck.rows.length > 0) {
          // If document exists in database but no file_data, update it
          if (!docCheck.rows[0].file_data) {
            await pool.query(
              "UPDATE documents SET file_data = $1, updated_at = NOW() WHERE id = $2",
              [fileData, docCheck.rows[0].id]
            );
            console.log(`Updated existing document record for loan ${loanId} with file data.`);
          } else {
            console.log(`Contract for loan ${loanId} already exists in database with file data.`);
          }
        } else {
          // Get client ID for this loan
          const loanCheck = await pool.query('SELECT client_id FROM loans WHERE id = $1', [loanId]);
          if (loanCheck.rows.length === 0) {
            console.log(`Could not find loan with ID ${loanId}. Skipping.`);
            continue;
          }
          
          // Insert new document record
          await pool.query(
            "INSERT INTO documents (loan_id, client_id, document_type, file_path, file_data, uploaded_at) VALUES ($1, $2, $3, $4, $5, NOW())",
            [loanId, loanCheck.rows[0].client_id, 'Signed Contract', file, fileData]
          );
          console.log(`Created new document record for loan ${loanId}.`);
        }
        
        // Delete the file from the filesystem
        fs.unlinkSync(filePath);
        console.log(`Deleted file: ${file}`);
      } catch (err) {
        console.error(`Error processing file ${file}:`, err);
      }
    }
    
    console.log('Contract migration and cleanup completed.');
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    await pool.end();
  }
}

migrateAndCleanup();
