create table if not exists rsvps (
  id bigserial primary key,
  full_name text not null,
  attend text not null check (attend in ('Joyfully accepts', 'Regretfully declines')),
  guests integer not null check (guests between 1 and 6),
  message text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists rsvps_created_at_idx on rsvps (created_at desc);
