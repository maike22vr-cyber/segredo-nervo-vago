-- Cole este script no SQL Editor do seu projeto gratuito no Supabase (https://supabase.com) e clique em RUN:

create table if not exists public.quiz_sessions (
  session_id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  entry_hour smallint default 22,
  utm_source text default 'direto',
  utm_campaign text default 'direto',
  utm_medium text default 'direto',
  utm_content text default 'direto',
  utm_term text default 'direto',
  fbclid text default '',
  variant text default 'A',
  max_page smallint not null default 1,
  visited_pages jsonb not null default '[1]'::jsonb,
  dwell_by_page jsonb not null default '{}'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  checkout_clicked boolean not null default false,
  purchased boolean not null default false,
  purchase_value numeric(10,2) not null default 0,
  hubla_invoice_id text
);

create index if not exists idx_quiz_sessions_created_at on public.quiz_sessions (created_at desc);
create index if not exists idx_quiz_sessions_utm_campaign on public.quiz_sessions (utm_campaign);
create index if not exists idx_quiz_sessions_purchased on public.quiz_sessions (purchased);

alter table public.quiz_sessions enable row level security;
grant all on table public.quiz_sessions to postgres, service_role;
