-- Migration: add structured address fields to client_personal_info
ALTER TABLE client_personal_info
  ADD COLUMN IF NOT EXISTS erf_no VARCHAR(50),
  ADD COLUMN IF NOT EXISTS street_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS suburb VARCHAR(150),
  ADD COLUMN IF NOT EXISTS city VARCHAR(150),
  ADD COLUMN IF NOT EXISTS country VARCHAR(150);

-- Ensure residential_address exists for the backfill step
ALTER TABLE client_personal_info
  ADD COLUMN IF NOT EXISTS residential_address TEXT;

-- Optional: backfill residential_address from structured parts if empty, using concat_ws to handle separators
UPDATE client_personal_info SET residential_address =
  concat_ws(', ',
    CASE WHEN erf_no IS NOT NULL AND erf_no <> '' THEN 'ERF ' || erf_no ELSE NULL END,
    NULLIF(street_name, ''),
    NULLIF(suburb, ''),
    NULLIF(city, ''),
    NULLIF(country, '')
  )
WHERE (residential_address IS NULL OR residential_address = '')
  AND (COALESCE(erf_no,'') <> '' OR COALESCE(suburb,'') <> '' OR COALESCE(city,'') <> '' OR COALESCE(country,'') <> '');

-- Repayment enhancements: add payment method fields and enforce payment_date NOT NULL
ALTER TABLE loan_repayments
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50);
ALTER TABLE loan_repayments
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(120);

-- If payment_date can be NULL on legacy rows, backfill with created_at::date where available
UPDATE loan_repayments
SET payment_date = COALESCE(payment_date, created_at::date)
WHERE payment_date IS NULL;

-- Enforce NOT NULL on payment_date
ALTER TABLE loan_repayments
  ALTER COLUMN payment_date SET NOT NULL;
