-- NaviSuRe Migration 0005: Deterministic Financial Engine Runs, Breakdowns, Scenarios & FutureShield
-- Depends on: 0004_customer_discovery_domain.sql

CREATE TABLE IF NOT EXISTS public.financial_calculation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code text UNIQUE NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  profile_snapshot_id uuid NOT NULL REFERENCES public.customer_discovery_snapshots(id) ON DELETE RESTRICT,
  engine_version text NOT NULL,
  computed_by text NOT NULL CHECK (computed_by IN ('python_deterministic_engine', 'mock_deterministic_fixture')),
  assumption_profile text NOT NULL DEFAULT 'baseline' CHECK (
    assumption_profile IN ('conservative', 'baseline', 'extended_horizon')
  ),
  assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  input_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  hlv_recommended_cover_inr numeric(16, 2) NOT NULL CHECK (hlv_recommended_cover_inr >= 0),
  needs_approach_cover_inr numeric(16, 2) NOT NULL CHECK (needs_approach_cover_inr >= 0),
  net_required_cover_inr numeric(16, 2) NOT NULL CHECK (net_required_cover_inr >= 0),
  protection_gap_inr numeric(16, 2) NOT NULL CHECK (protection_gap_inr >= 0),
  recommended_tenure_years integer NOT NULL CHECK (recommended_tenure_years BETWEEN 5 AND 60),
  estimated_affordable_premium_inr numeric(15, 2) NOT NULL CHECK (estimated_affordable_premium_inr >= 0),
  affordability_status text NOT NULL CHECK (affordability_status IN ('within_budget', 'stretched', 'exceeds_budget')),
  missing_inputs text[] NOT NULL DEFAULT ARRAY[]::text[],
  limitations text[] NOT NULL DEFAULT ARRAY[]::text[],
  acknowledges_non_health_job_loss_boundary boolean NOT NULL DEFAULT true,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_calc_runs_user_created ON public.financial_calculation_runs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.financial_calculation_breakdowns (
  run_id uuid PRIMARY KEY REFERENCES public.financial_calculation_runs(id) ON DELETE CASCADE,
  income_replacement_inr numeric(16, 2) NOT NULL CHECK (income_replacement_inr >= 0),
  liabilities_to_clear_inr numeric(16, 2) NOT NULL CHECK (liabilities_to_clear_inr >= 0),
  education_and_long_term_goals_inr numeric(16, 2) NOT NULL CHECK (education_and_long_term_goals_inr >= 0),
  eligible_liquid_assets_offset_inr numeric(16, 2) NOT NULL CHECK (eligible_liquid_assets_offset_inr >= 0),
  existing_life_cover_offset_inr numeric(16, 2) NOT NULL CHECK (existing_life_cover_offset_inr >= 0)
);

CREATE TABLE IF NOT EXISTS public.financial_scenario_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  base_calculation_run_id uuid NOT NULL REFERENCES public.financial_calculation_runs(id) ON DELETE CASCADE,
  coverage_focus text NOT NULL CHECK (coverage_focus IN ('balanced_needs', 'gap_closing', 'hlv_full')),
  annual_budget_inr numeric(15, 2),
  annual_budget_status public.onboarding_field_status NOT NULL DEFAULT 'not_provided',
  selected_tenures_years integer[] NOT NULL CHECK (cardinality(selected_tenures_years) BETWEEN 1 AND 4),
  results_json jsonb NOT NULL,
  engine_version text NOT NULL,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_financial_scenarios_user ON public.financial_scenario_runs (user_id, created_at DESC);

-- FutureShield hypothetical sensitivity simulation runs (must ALWAYS carry hypothetical-only invariant)
CREATE TABLE IF NOT EXISTS public.futureshield_scenario_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_code text UNIQUE NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  base_calculation_run_id uuid REFERENCES public.financial_calculation_runs(id) ON DELETE SET NULL,
  income_shock_percent numeric(5, 2) NOT NULL CHECK (income_shock_percent BETWEEN 0 AND 90),
  expense_increase_percent numeric(5, 2) NOT NULL CHECK (expense_increase_percent BETWEEN 0 AND 150),
  tenure_years integer NOT NULL CHECK (tenure_years BETWEEN 5 AND 50),
  proposed_cover_inr numeric(16, 2) NOT NULL CHECK (proposed_cover_inr BETWEEN 100000 AND 500000000),
  baseline_shortfall_inr numeric(16, 2) NOT NULL,
  stressed_shortfall_inr numeric(16, 2) NOT NULL,
  monthly_surplus_before_inr numeric(15, 2) NOT NULL,
  monthly_surplus_after_inr numeric(15, 2) NOT NULL,
  premium_affordability_flag text NOT NULL CHECK (
    premium_affordability_flag IN ('sustainable_in_scenario', 'strained_in_scenario', 'unaffordable_in_scenario')
  ),
  is_hypothetical_sensitivity_only boolean NOT NULL DEFAULT true CHECK (is_hypothetical_sensitivity_only = true),
  assumptions_and_limitations text[] NOT NULL DEFAULT ARRAY[]::text[],
  engine_version text NOT NULL,
  data_origin public.data_origin NOT NULL DEFAULT 'live_verified',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_futureshield_user_created ON public.futureshield_scenario_runs (user_id, created_at DESC);
