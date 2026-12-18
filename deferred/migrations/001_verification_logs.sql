create table if not exists verification_logs (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  ok boolean not null,
  status text not null,
  bank text,
  declared integer,
  read_amount integer,
  message text,
  ref_code text,
  first_name text,
  last_name text,
  phone text,
  document_id text,
  email text,
  amount integer,
  days integer,
  total integer
);

create index if not exists verification_logs_created_at_idx
  on verification_logs (created_at desc);

create table if not exists admin_sessions (
  token text primary key,
  expires_at timestamptz not null
);

create index if not exists admin_sessions_expires_at_idx
  on admin_sessions (expires_at);
