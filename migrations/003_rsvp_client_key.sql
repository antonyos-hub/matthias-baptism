alter table rsvps add column if not exists client_key text not null default '';

create index if not exists rsvps_client_key_created_idx on rsvps (client_key, created_at desc);
create index if not exists rsvps_name_created_idx on rsvps (full_name, created_at desc);
