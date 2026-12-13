-- NaviSuRe Migration 0004: Customer Discovery Domain (Categories A-D, Unknown != 0 Integrity)
-- Depends on: 0002_identity_auth_and_consent.sql

CREATE TABLE IF NOT EXISTS public.customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  profile_code text UNIQUE NOT NULL,
  date_of_birth date,
  age_years integer CHECK (age_years IS NULL OR (age_years BETWEEN 18 AND 85)),
  occupation text,
  employment_status text CHECK (
    employment_status IS NULL OR employment_status IN ('salaried', 'self_employed', 'business', 'homemaker', 'retired', 'other')
  ),
  income_source text,
  marital_status text CHECK (
    marital_status IS NULL OR marital_status IN ('single', 'married', 'widowed', 'separated', 'prefer_not_to_say')
  ),
  financially_supports_dependents boolean,
  financial_support_level text CHECK (
    financial_support_level IS NULL OR financial_support_level IN ('primary', 'partial', 'none')
  ),
  tobacco_use boolean,
  annual_income_inr numeric(15, 2) CHECK (annual_income_inr IS NULL OR annual_income_inr >= 0),
  annual_income_status public.onboarding_field_status NOT NULL DEFAULT 'not_provided',
  monthly_expenses_inr numeric(15, 2) CHECK (monthly_expenses_inr IS NULL OR monthly_expenses_inr >= 0),
  monthly_expenses_status public.onboarding_field_status NOT NULL DEFAULT 'not_provided',
  annual_premium_budget_inr numeric(15, 2) CHECK (annual_premium_budget_inr IS NULL OR annual_premium_budget_inr >= 0),
  annual_premium_budget_status public.onboarding_field_status NOT NULL DEFAULT 'not_provided',
  completion_percent integer NOT NULL DEFAULT 0 CHECK (completion_percent BETWEEN 0 AND 100),
  missing_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  customer_confirmed boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  is_synthetic_fixture boolean NOT NULL DEFAULT false,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_annual_income_unknown_vs_zero CHECK (
    (annual_income_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND annual_income_inr IS NULL)
    OR (annual_income_status = 'zero' AND annual_income_inr = 0)
    OR (annual_income_status = 'known' AND annual_income_inr >= 0)
  ),
  CONSTRAINT ck_monthly_expenses_unknown_vs_zero CHECK (
    (monthly_expenses_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND monthly_expenses_inr IS NULL)
    OR (monthly_expenses_status = 'zero' AND monthly_expenses_inr = 0)
    OR (monthly_expenses_status = 'known' AND monthly_expenses_inr >= 0)
  ),
  CONSTRAINT ck_budget_unknown_vs_zero CHECK (
    (annual_premium_budget_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND annual_premium_budget_inr IS NULL)
    OR (annual_premium_budget_status = 'zero' AND annual_premium_budget_inr = 0)
    OR (annual_premium_budget_status = 'known' AND annual_premium_budget_inr >= 0)
  )
);

CREATE TRIGGER trg_customer_profiles_updated_at
  BEFORE UPDATE ON public.customer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Granular 26-field onboarding state & AI extraction provenance tracking (never overwrites manual confirmation)
CREATE TABLE IF NOT EXISTS public.customer_profile_field_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('personal', 'family', 'responsibilities', 'protection')),
  field_key text NOT NULL,
  field_status public.onboarding_field_status NOT NULL DEFAULT 'not_provided',
  value_json jsonb,
  source_kind public.field_source_kind NOT NULL DEFAULT 'none',
  source_utterance text,
  confidence text CHECK (confidence IS NULL OR confidence IN ('high', 'medium', 'needs_clarification')),
  validation_status text NOT NULL DEFAULT 'unvalidated' CHECK (validation_status IN ('unvalidated', 'valid', 'needs_review')),
  manually_confirmed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_customer_field_key UNIQUE (user_id, field_key),
  CONSTRAINT ck_field_state_unknown_null CHECK (
    field_status NOT IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification')
    OR value_json IS NULL
  )
);

CREATE TRIGGER trg_customer_field_states_updated_at
  BEFORE UPDATE ON public.customer_profile_field_states
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Dependents (privacy-minimized: relationships and approximate ages only — zero direct PII)
CREATE TABLE IF NOT EXISTS public.customer_dependents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  relationship text NOT NULL CHECK (relationship IN ('spouse', 'child', 'parent', 'sibling', 'other')),
  age_years integer CHECK (age_years IS NULL OR (age_years BETWEEN 0 AND 110)),
  age_band text,
  financially_dependent boolean NOT NULL DEFAULT true,
  education_goal_inr numeric(15, 2) CHECK (education_goal_inr IS NULL OR education_goal_inr >= 0),
  target_year integer CHECK (target_year IS NULL OR (target_year BETWEEN 2025 AND 2100)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_customer_dependents_updated_at
  BEFORE UPDATE ON public.customer_dependents
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Income streams (monthly/annual/irregular)
CREATE TABLE IF NOT EXISTS public.customer_income_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  income_frequency text NOT NULL CHECK (income_frequency IN ('monthly', 'annual', 'irregular')),
  amount_inr numeric(15, 2),
  field_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  source_kind public.field_source_kind NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_income_stream_amount CHECK (
    (field_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND amount_inr IS NULL)
    OR (field_status = 'zero' AND amount_inr = 0)
    OR (field_status = 'known' AND amount_inr >= 0)
  )
);

-- Household & personal expenses
CREATE TABLE IF NOT EXISTS public.customer_expense_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expense_kind text NOT NULL CHECK (expense_kind IN ('household', 'personal', 'dependent_care', 'premium_commitment', 'other')),
  monthly_amount_inr numeric(15, 2),
  field_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_expense_amount CHECK (
    (field_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND monthly_amount_inr IS NULL)
    OR (field_status = 'zero' AND monthly_amount_inr = 0)
    OR (field_status = 'known' AND monthly_amount_inr >= 0)
  )
);

-- Assets (strict liquidity separation: real estate CANNOT be flagged liquid or eligible_for_cover_offset!)
CREATE TABLE IF NOT EXISTS public.customer_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('cash_bank', 'fd_debt', 'equity_mf', 'pf_ppf', 'real_estate', 'gold', 'other')),
  amount_inr numeric(15, 2),
  field_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  is_liquid boolean NOT NULL DEFAULT false,
  eligible_for_cover_offset boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_real_estate_never_liquid_offset CHECK (
    category <> 'real_estate' OR (is_liquid = false AND eligible_for_cover_offset = false)
  ),
  CONSTRAINT ck_asset_offset_requires_liquid CHECK (
    eligible_for_cover_offset = false OR is_liquid = true
  ),
  CONSTRAINT ck_asset_amount CHECK (
    (field_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND amount_inr IS NULL)
    OR (field_status = 'zero' AND amount_inr = 0)
    OR (field_status = 'known' AND amount_inr >= 0)
  )
);

-- Liabilities & EMIs
CREATE TABLE IF NOT EXISTS public.customer_liabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('home_loan', 'education_loan', 'personal_loan', 'vehicle_loan', 'combined_loan', 'other')),
  outstanding_inr numeric(15, 2),
  outstanding_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  monthly_emi_inr numeric(15, 2),
  emi_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  remaining_months integer CHECK (remaining_months IS NULL OR remaining_months >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_liability_outstanding CHECK (
    (outstanding_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND outstanding_inr IS NULL)
    OR (outstanding_status = 'zero' AND outstanding_inr = 0)
    OR (outstanding_status = 'known' AND outstanding_inr >= 0)
  ),
  CONSTRAINT ck_liability_emi CHECK (
    (emi_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND monthly_emi_inr IS NULL)
    OR (emi_status = 'zero' AND monthly_emi_inr = 0)
    OR (emi_status = 'known' AND monthly_emi_inr >= 0)
  )
);

-- Long-term financial goals
CREATE TABLE IF NOT EXISTS public.customer_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_amount_inr numeric(15, 2),
  field_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  target_year integer CHECK (target_year IS NULL OR (target_year BETWEEN 2025 AND 2100)),
  horizon_years integer CHECK (horizon_years IS NULL OR (horizon_years BETWEEN 1 AND 60)),
  priority text NOT NULL DEFAULT 'essential' CHECK (priority IN ('essential', 'important', 'aspirational')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Existing life insurance cover (explicitly distinguishes employer cover portability and Unknown != 0)
CREATE TABLE IF NOT EXISTS public.customer_existing_covers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  policy_type text NOT NULL CHECK (policy_type IN ('term_life', 'endowment', 'ulip', 'group_term', 'other_life')),
  is_employer_cover boolean NOT NULL DEFAULT false,
  sum_assured_inr numeric(15, 2),
  sum_assured_status public.onboarding_field_status NOT NULL DEFAULT 'known',
  annual_premium_inr numeric(15, 2) CHECK (annual_premium_inr IS NULL OR annual_premium_inr >= 0),
  remaining_years integer CHECK (remaining_years IS NULL OR (remaining_years BETWEEN 0 AND 70)),
  policy_status text NOT NULL DEFAULT 'active' CHECK (
    policy_status IN ('active', 'lapsed_grace', 'paid_up', 'unknown', 'not_applicable')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_existing_cover_amount CHECK (
    (sum_assured_status IN ('unknown', 'not_provided', 'not_applicable', 'awaiting_clarification') AND sum_assured_inr IS NULL)
    OR (sum_assured_status = 'zero' AND sum_assured_inr = 0)
    OR (sum_assured_status = 'known' AND sum_assured_inr >= 0)
  )
);

-- Immutable discovery snapshots passed into deterministic engine runs
CREATE TABLE IF NOT EXISTS public.customer_discovery_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  snapshot_payload jsonb NOT NULL,
  missing_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  completion_percent integer NOT NULL CHECK (completion_percent BETWEEN 0 AND 100),
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_discovery_snapshots_user_created ON public.customer_discovery_snapshots (user_id, created_at DESC);
