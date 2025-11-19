-- Quick Performance Index Application Script
-- Run this on your existing database to immediately improve performance

-- Apply the most critical indexes first (these will have the biggest impact)

-- 1. LOANS TABLE (biggest performance impact)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_client_id_created_at ON loans(client_id, created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_status_created_at ON loans(status, created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_client_status ON loans(client_id, status);

-- 2. CLIENT LOOKUPS (authentication and user sessions)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_personal_user_id ON client_personal_info(user_id) WHERE is_active = true;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_email_active ON users(email) WHERE is_active = true;

-- 3. DOCUMENT QUERIES (file uploads/downloads)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_documents_client_type_uploaded ON documents(client_id, document_type, uploaded_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_documents_client_only ON documents(client_id, uploaded_at DESC) WHERE loan_id IS NULL;

-- 4. CHILD TABLE JOINS (frequently joined tables)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_occupation_active ON client_occupation_info(client_id) WHERE is_active = true;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_bank_active ON client_bank_info(client_id) WHERE is_active = true;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loan_repayments_loan_date ON loan_repayments(loan_id, payment_date DESC);

-- 5. ACTIVE LOANS ONLY (most common filtering)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_active_only ON loans(client_id, created_at DESC) WHERE status NOT IN ('Paid Off', 'Rejected', 'Cancelled');

-- Update table statistics
ANALYZE loans;
ANALYZE client_personal_info;
ANALYZE documents;
ANALYZE users;

SELECT 'Critical performance indexes applied successfully!' as result;