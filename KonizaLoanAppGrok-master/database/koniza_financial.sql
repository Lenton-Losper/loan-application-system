-- Database creation
CREATE DATABASE koniza_financial;
\c koniza_financial;

-- Users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  must_change_password BOOLEAN DEFAULT TRUE,
  is_active BOOLEAN DEFAULT TRUE
);

-- Roles table
CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Permissions table
CREATE TABLE permissions (
  id SERIAL PRIMARY KEY,
  module_name VARCHAR(100) NOT NULL,
  role_id INT REFERENCES roles(id),
  can_access BOOLEAN DEFAULT FALSE
);

-- Personal Information Table
CREATE TABLE client_personal_info (
  id SERIAL PRIMARY KEY,
  user_id INT UNIQUE REFERENCES users(id),
  id_passport_no VARCHAR(50) NOT NULL,
  first_name VARCHAR(100),
  middle_name VARCHAR(100),
  last_name VARCHAR(100),
  gender VARCHAR(20),
  postal_address TEXT,
  -- Structured physical address fields
  erf_no VARCHAR(50),
  street_name VARCHAR(200),
  suburb VARCHAR(150),
  city VARCHAR(150),
  country VARCHAR(150),
  -- Backwards-compatible freeform address (will be auto-composed from structured fields when provided)
  residential_address TEXT,
  phone_number VARCHAR(20),
  marital_status VARCHAR(50),
  email VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Occupation Information Table
CREATE TABLE client_occupation_info (
  id SERIAL PRIMARY KEY,
  client_id INT UNIQUE REFERENCES client_personal_info(id),
  occupation VARCHAR(100),
  employer_name VARCHAR(255),
  employer_phone VARCHAR(20),
  employer_address TEXT,
  payslip_number VARCHAR(50),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Bank Details Table
CREATE TABLE client_bank_info (
  id SERIAL PRIMARY KEY,
  client_id INT UNIQUE REFERENCES client_personal_info(id),
  bank_name VARCHAR(100),
  branch_code VARCHAR(50),
  account_number VARCHAR(50) NOT NULL,
  account_type VARCHAR(20) CHECK (account_type IN ('Cheque', 'Savings', 'Transmission')),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Loans table
CREATE TABLE loans (
  id SERIAL PRIMARY KEY,
  client_id INT REFERENCES client_personal_info(id),
  principal_amount DECIMAL(10, 2) NOT NULL,
  interest_rate DECIMAL(5, 2) NOT NULL,
  duration_months INT CHECK (duration_months <= 5),
  monthly_payment DECIMAL(10, 2) NOT NULL,
  start_date DATE NOT NULL,
  application_type VARCHAR(20) CHECK (application_type IN ('Online','Walk-in')),
  status VARCHAR(20) CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Outstanding', 'Paid Off', 'Awaiting Staff','Awaiting Client','Cancelled')),
  rejection_reason TEXT,
  principal_amount_plus_interest DECIMAL(12,2),
  due_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE documents (
  id SERIAL PRIMARY KEY,
  client_id INT REFERENCES client_personal_info(id),
  loan_id INT REFERENCES loans(id),
  document_type VARCHAR(50) CHECK (document_type IN ('Identification', 'Payslip', 'Bank Statement', 'Online Client Photo', 'Signed Contract', 'Proof Of Residence')),
  file_path VARCHAR(255),
  file_data BYTEA,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  uploaded_by INT REFERENCES users(id),
  CONSTRAINT unique_loan_contract UNIQUE (loan_id, document_type)
);

-- Invoices table
CREATE TABLE invoices (
  id SERIAL PRIMARY KEY,
  loan_id INT REFERENCES loans(id),
  client_id INT REFERENCES client_personal_info(id),
  amount_due DECIMAL(10, 2) NOT NULL,
  overdue_interest DECIMAL(10, 2) DEFAULT 0.00,
  due_date DATE NOT NULL,
  status VARCHAR(20) CHECK (status IN ('Pending', 'Paid', 'Overdue')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Audit trail table
CREATE TABLE audit_trail (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  action VARCHAR(255) NOT NULL,
  entity_type VARCHAR(50),
  entity_id INT,
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for audit_trail to speed lookups and investigations
CREATE INDEX IF NOT EXISTS idx_audit_user_created_at ON audit_trail(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_trail(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_details_gin ON audit_trail USING gin (details);

-- Company configuration table
CREATE TABLE company_config (
  id SERIAL PRIMARY KEY,
  company_name VARCHAR(255) NOT NULL,
  logo_path VARCHAR(255),
  address TEXT NOT NULL,
  phone_number VARCHAR(20),
  email VARCHAR(255),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Loan repayments table
CREATE TABLE loan_repayments (
  id SERIAL PRIMARY KEY,
  loan_id INT REFERENCES loans(id),
  client_id INT REFERENCES client_personal_info(id),
  amount_paid DECIMAL(10, 2) NOT NULL,
  payment_date DATE NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  payment_reference VARCHAR(120),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Interest Rates Table
CREATE TABLE interest_rates (
  id SERIAL PRIMARY KEY,
  rate DECIMAL(5,2) NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Ensure file_data column exists for binary storage (idempotent)
ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_data BYTEA;

-- Add 'Awaiting Client' to the status check constraint
ALTER TABLE loans DROP CONSTRAINT IF EXISTS loans_status_check;
ALTER TABLE loans ADD CONSTRAINT loans_status_check
CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Outstanding', 'Paid Off', 'Awaiting Staff', 'Awaiting Client', 'Awaiting Approval','Cancelled'));

-- Update any existing column with the new constraint if needed
COMMENT ON COLUMN loans.status IS 'Loan status: Pending, Approved, Rejected, Outstanding, Paid Off, Awaiting Staff, Awaiting Client';

-- Link loans to loan_reasons via a nullable foreign key (idempotent)
ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS loan_reason_id INT REFERENCES loan_reasons(id);

-- Helpful index for filtering/grouping by reason
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'idx_loans_loan_reason_id' AND n.nspname = 'public'
  ) THEN
    CREATE INDEX idx_loans_loan_reason_id ON loans(loan_reason_id);
  END IF;
END$$;

-- Insert roles
INSERT INTO roles (name, description) VALUES
  ('Admin', 'Full access to all modules'),
  ('Staff', 'Client and loan management'),
  ('Client', 'View profile and loans')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description,
  updated_at = CURRENT_TIMESTAMP;

-- Permissions will be seeded by the merged Assigned_Permissions block below

-- Seed admin user only (password hash pre-generated). Reference role by name to avoid assuming IDs
INSERT INTO users (email, password, role_id, is_active)
VALUES (
  'admin@example.com',
  '$2a$12$au5XE.TwrJCi0TAFbUd4o.nCtX1CmoZO8//GCpWxyGFU3j2l0RS52',
  (SELECT id FROM roles WHERE name = 'Admin'),
  true
)
ON CONFLICT (email) DO UPDATE SET
  role_id = COALESCE((SELECT id FROM roles WHERE name = 'Admin'), users.role_id),
  is_active = TRUE,
  updated_at = CURRENT_TIMESTAMP;

-- Loan notes table: store free-form notes, internal flags, and optional metadata per loan
CREATE TABLE loan_notes (
  id SERIAL PRIMARY KEY,
  loan_id INT REFERENCES loans(id) ON DELETE CASCADE,
  created_by INT REFERENCES users(id),
  note_text TEXT NOT NULL,
  note_type VARCHAR(50) DEFAULT 'General', -- e.g. 'General','Underwriting','Collection'
  is_internal BOOLEAN DEFAULT FALSE, -- internal-only notes (not shown to client)
  metadata JSONB DEFAULT '{}'::jsonb, -- optional structured metadata (tags, tags, source, etc.)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes to speed typical lookups
CREATE INDEX idx_loan_notes_loan_id ON loan_notes(loan_id);
CREATE INDEX idx_loan_notes_created_by ON loan_notes(created_by);

-- Trigger to keep updated_at current
CREATE OR REPLACE FUNCTION set_loan_notes_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_loan_notes_updated_at
BEFORE UPDATE ON loan_notes
FOR EACH ROW EXECUTE FUNCTION set_loan_notes_updated_at();

COMMENT ON TABLE loan_notes IS 'Notes attached to loans. Use is_internal to hide from clients. metadata JSONB for extensibility.';


-- 1) Add the column if it doesn't exist, defaulting to current timestamp for new rows
ALTER TABLE roles
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- 2) Backfill existing rows (set any NULLs to now)
UPDATE roles
SET created_at = COALESCE(created_at, NOW())
WHERE created_at IS NULL;

-- Ensure uniqueness of permissions per role and module for robust upserts
-- For existing databases, this will create the unique index if it doesn't exist
CREATE UNIQUE INDEX IF NOT EXISTS uniq_permissions_role_module
  ON permissions(role_id, module_name);

-- Helpful indexes for common lookups
CREATE INDEX IF NOT EXISTS idx_permissions_module ON permissions(module_name);
CREATE INDEX IF NOT EXISTS idx_permissions_role ON permissions(role_id);

-- Add bank detail columns to company_config if not present
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100);
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS branch_code VARCHAR(50);
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS account_number VARCHAR(50);
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS account_type VARCHAR(20) CHECK (account_type IN ('Cheque','Savings','Transmission'));

-- Optional: backfill account_type to NULL where invalid (for older rows)
UPDATE company_config SET account_type = NULL WHERE account_type NOT IN ('Cheque','Savings','Transmission');

-- Store logo binary in DB instead of filesystem
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS logo_data BYTEA;
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS logo_mime VARCHAR(100);
ALTER TABLE company_config ADD COLUMN IF NOT EXISTS logo_filename VARCHAR(255);

-- Merge Assigned_Permissions.sql to finalize permissions
-- 1) Enable all desired permissions (update existing rows to true)
WITH role_ids AS (
  SELECT
    MAX(CASE WHEN name = 'Admin'   THEN id END) AS admin_id,
    MAX(CASE WHEN name = 'Staff'   THEN id END) AS staff_id,
    MAX(CASE WHEN name = 'Client'  THEN id END) AS client_id,
    MAX(CASE WHEN name = 'Manager' THEN id END) AS manager_id
  FROM roles
),
desired AS (
  -- Admin
  SELECT module_name, (SELECT admin_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageUsers'),
    ('ManageClients'),
    ('ManageLoans'),
    ('ManageConfig'),
    ('ApproveLoans'),
    ('RejectLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('RevertLoan'),
    ('UndoRePayments'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor'),
    ('Audits')
  ) AS t(module_name)
  UNION ALL
  -- Manager
  SELECT module_name, (SELECT manager_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageClients'),
    ('ManageLoans'),
    ('ApproveLoans'),
    ('RejectLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('RevertLoan'),
    ('UndoRePayments'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor')
  ) AS t(module_name)
  UNION ALL
  -- Staff (no Approve/Reject/Revert)
  SELECT module_name, (SELECT staff_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageClients'),
    ('ManageLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor')
  ) AS t(module_name)
  UNION ALL
  -- Client
  SELECT module_name, (SELECT client_id FROM role_ids) AS role_id FROM (VALUES
    ('SignDocuments'),
    ('ViewProfile')
  ) AS t(module_name)
)
UPDATE permissions p
SET can_access = TRUE
FROM desired d
WHERE p.role_id = d.role_id
  AND p.module_name = d.module_name;

-- 2) Insert any missing desired permissions as true (guard against NULL role_id)
WITH role_ids AS (
  SELECT
    MAX(CASE WHEN name = 'Admin'   THEN id END) AS admin_id,
    MAX(CASE WHEN name = 'Staff'   THEN id END) AS staff_id,
    MAX(CASE WHEN name = 'Client'  THEN id END) AS client_id,
    MAX(CASE WHEN name = 'Manager' THEN id END) AS manager_id
  FROM roles
),
desired AS (
  -- Admin
  SELECT module_name, (SELECT admin_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageUsers'),
    ('ManageClients'),
    ('ManageLoans'),
    ('ManageConfig'),
    ('ApproveLoans'),
    ('RejectLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('RevertLoan'),
    ('UndoRePayments'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor'),
    ('Audits')
  ) AS t(module_name)
  UNION ALL
  -- Manager
  SELECT module_name, (SELECT manager_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageClients'),
    ('ManageLoans'),
    ('ApproveLoans'),
    ('RejectLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('RevertLoan'),
    ('UndoRePayments'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor')
  ) AS t(module_name)
  UNION ALL
  -- Staff (no Approve/Reject/Revert)
  SELECT module_name, (SELECT staff_id FROM role_ids) AS role_id FROM (VALUES
    ('ManageClients'),
    ('ManageLoans'),
    ('EditLoan'),
    ('CancelLoan'),
    ('EnterRepayment'),
    ('ViewLoans'),
    ('ExportLoans'),
    ('RunOverdueProcessor')
  ) AS t(module_name)
  UNION ALL
  -- Client
  SELECT module_name, (SELECT client_id FROM role_ids) AS role_id FROM (VALUES
    ('SignDocuments'),
    ('ViewProfile')
  ) AS t(module_name)
)
INSERT INTO permissions (module_name, role_id, can_access)
SELECT d.module_name, d.role_id, TRUE
FROM desired d
LEFT JOIN permissions p
  ON p.module_name = d.module_name AND p.role_id = d.role_id
WHERE p.id IS NULL AND d.role_id IS NOT NULL;

-- 3) Explicitly revoke Staff approval-related permissions (set to false)
WITH role_ids AS (
  SELECT
    MAX(CASE WHEN name = 'Admin'   THEN id END) AS admin_id,
    MAX(CASE WHEN name = 'Staff'   THEN id END) AS staff_id,
    MAX(CASE WHEN name = 'Client'  THEN id END) AS client_id,
    MAX(CASE WHEN name = 'Manager' THEN id END) AS manager_id
  FROM roles
),
revokes_staff AS (
  SELECT module_name, (SELECT staff_id FROM role_ids) AS role_id FROM (VALUES
    ('ApproveLoans'),
    ('RejectLoans'),
    ('RevertLoan')
  ) AS t(module_name)
)
UPDATE permissions p
SET can_access = FALSE
FROM revokes_staff r
WHERE p.role_id = r.role_id
  AND p.module_name = r.module_name;

-- =============================================================================
-- LOOKUP TABLES: LOAN REASONS
-- =============================================================================

-- Loan Reasons Table (idempotent)
CREATE TABLE IF NOT EXISTS loan_reasons (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed default loan reasons (idempotent upsert by name)
INSERT INTO loan_reasons (name, description, is_active)
VALUES
  ('Business',     'Business-related expenses',        TRUE),
  ('Housing',      'Housing-related expenses',         TRUE),
  ('Education',    'Education-related expenses',       TRUE),
  ('Furniture',    'Furniture purchase',               TRUE),
  ('Consumption',  'General consumption',              TRUE),
  ('Other uses',   'Other (miscellaneous) purposes',   TRUE)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  is_active   = EXCLUDED.is_active,
  updated_at  = CURRENT_TIMESTAMP;

-- Helpful index for typical lookups
CREATE INDEX IF NOT EXISTS idx_loan_reasons_active_name ON loan_reasons(is_active, name);

-- =============================================================================
-- PERFORMANCE OPTIMIZATION INDEXES
-- =============================================================================

-- Critical indexes for core relationships and query performance
-- These indexes target the most frequent query patterns in the application

-- LOANS TABLE - Primary performance bottlenecks
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_client_id_created_at 
ON loans(client_id, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_status_created_at 
ON loans(status, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_client_status 
ON loans(client_id, status);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_due_date_status 
ON loans(due_date, status) WHERE due_date IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_application_type 
ON loans(application_type);

-- CLIENT TABLES - Heavily used in JOINs
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_personal_user_id 
ON client_personal_info(user_id) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_personal_active_created 
ON client_personal_info(is_active, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_personal_id_passport 
ON client_personal_info(id_passport_no) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_personal_email 
ON client_personal_info(email) WHERE is_active = true AND email IS NOT NULL;

-- DOCUMENT MANAGEMENT
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_documents_client_type_uploaded 
ON documents(client_id, document_type, uploaded_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_documents_loan_type 
ON documents(loan_id, document_type) WHERE loan_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_documents_client_only 
ON documents(client_id, uploaded_at DESC) WHERE loan_id IS NULL;

-- CHILD TABLES
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_occupation_active 
ON client_occupation_info(client_id) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_client_bank_active 
ON client_bank_info(client_id) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loan_repayments_loan_date 
ON loan_repayments(loan_id, payment_date DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loan_repayments_client_date 
ON loan_repayments(client_id, payment_date DESC);

-- USER MANAGEMENT
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_email_active 
ON users(email) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_role_active 
ON users(role_id, is_active);

-- PARTIAL INDEXES FOR SPECIFIC USE CASES
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_active_only 
ON loans(client_id, created_at DESC) 
WHERE status NOT IN ('Paid Off', 'Rejected', 'Cancelled');

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_overdue 
ON loans(due_date, client_id) 
WHERE status = 'Outstanding' AND due_date < CURRENT_DATE;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_loans_pending_approval 
ON loans(created_at DESC) 
WHERE status IN ('Pending', 'Awaiting Staff', 'Awaiting Client');

-- Update statistics for better query planning
ANALYZE users;
ANALYZE client_personal_info;
ANALYZE client_occupation_info;
ANALYZE client_bank_info;
ANALYZE loans;
ANALYZE documents;
ANALYZE loan_repayments;
ANALYZE permissions;
ANALYZE audit_trail;
