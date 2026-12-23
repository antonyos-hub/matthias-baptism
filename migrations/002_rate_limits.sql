create table if not exists rate_limits (
  id bigserial primary key,
  bucket text not null,
  client_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limits_lookup_idx on rate_limits (bucket, client_key, created_at desc);
