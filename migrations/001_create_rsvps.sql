create table if not exists rsvps (
  id bigserial primary key,
  full_name text not null,
  attend text not null check (attend in ('Joyfully accepts', 'Regretfully declines')),
  adults integer not null check (adults between 0 and 8),
  kids integer not null check (kids between 0 and 8),
  message text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists rsvps_created_at_idx on rsvps (created_at desc);

create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
