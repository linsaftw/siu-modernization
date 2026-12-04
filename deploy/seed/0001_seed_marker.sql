-- Seed 0001: synthetic-only dataset marker (seed year 2027).
-- Applied by scripts/seed-demo.sh inside one transaction; recorded in public.demo_seed_history.
-- Domain fixtures are added by their modules as later numbered files (0100+ ranges per module).
-- Owner: infra. No personal data. Idempotent even if re-applied by hand.

CREATE TABLE IF NOT EXISTS public.demo_seed_marker (
    key   text PRIMARY KEY,
    value text NOT NULL
);

INSERT INTO public.demo_seed_marker (key, value) VALUES
    ('dataset', 'synthetic-only'),
    ('seed_year', '2027'),
    ('institution', 'Campus Abierto Demo')
ON CONFLICT (key) DO NOTHING;
