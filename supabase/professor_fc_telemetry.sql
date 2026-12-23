-- Professor FC — Telemetria Leve e Feedback Anônimo (100% aditivo, zero DROP)

CREATE TABLE IF NOT EXISTS public.professor_fc_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  session_id text NOT NULL CHECK (char_length(session_id) <= 64),
  event_name text NOT NULL CHECK (char_length(event_name) <= 48),
  club_id text CHECK (club_id IS NULL OR char_length(club_id) <= 64),
  division smallint CHECK (division IS NULL OR division IN (1, 2)),
  season smallint CHECK (season IS NULL OR (season >= 1 AND season <= 200)),
  round smallint CHECK (round IS NULL OR (round >= 0 AND round <= 60)),
  device text CHECK (device IS NULL OR device IN ('mobile', 'desktop')),
  host text CHECK (host IS NULL OR char_length(host) <= 64),
  viewport_w integer CHECK (viewport_w IS NULL OR (viewport_w >= 100 AND viewport_w <= 10000)),
  meta jsonb DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_pfc_events_created_at ON public.professor_fc_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pfc_events_session_event ON public.professor_fc_events (session_id, event_name);

ALTER TABLE public.professor_fc_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'professor_fc_events' AND policyname = 'pfc_events_anon_insert'
  ) THEN
    CREATE POLICY "pfc_events_anon_insert"
      ON public.professor_fc_events FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.professor_fc_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  session_id text NOT NULL CHECK (char_length(session_id) <= 64),
  rating smallint NOT NULL CHECK (rating >= 1 AND rating <= 5),
  category text NOT NULL CHECK (category IN ('BUG', 'MOBILE', 'BALANCEAMENTO', 'SUGESTAO', 'ELOGIO')),
  message text NOT NULL CHECK (char_length(message) <= 1000),
  club_name text CHECK (club_name IS NULL OR char_length(club_name) <= 80),
  season smallint,
  round smallint,
  device text CHECK (device IS NULL OR device IN ('mobile', 'desktop')),
  host text CHECK (host IS NULL OR char_length(host) <= 64),
  viewport_w integer
);

CREATE INDEX IF NOT EXISTS idx_pfc_feedback_created_at ON public.professor_fc_feedback (created_at DESC);

ALTER TABLE public.professor_fc_feedback ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'professor_fc_feedback' AND policyname = 'pfc_feedback_anon_insert'
  ) THEN
    CREATE POLICY "pfc_feedback_anon_insert"
      ON public.professor_fc_feedback FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;
END $$;
