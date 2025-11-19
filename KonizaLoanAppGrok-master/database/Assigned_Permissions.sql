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
    ('RunOverdueProcessor')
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

-- 2) Insert any missing desired permissions as true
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
    ('RunOverdueProcessor')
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
WHERE p.id IS NULL;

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

-- Optional sanity check:
-- SELECT r.name AS role, p.module_name, p.can_access
-- FROM permissions p
-- JOIN roles r ON r.id = p.role_id
-- ORDER BY r.name, p.module_name;