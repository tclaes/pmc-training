create table public.training_status (
  id int primary key default 1 check (id = 1),
  state text not null check (state in ('on','off','doubt','unknown')),
  label text not null,
  trainer_updated_at timestamptz,
  checked_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  failures int not null default 0
);
create table public.status_events (
  id bigint generated always as identity primary key,
  previous_state text, state text not null, label text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz, sent_count int
);
create table public.sessions (
  uid text primary key, title text not null, group_name text not null,
  location text, starts_at timestamptz not null, ends_at timestamptz
);
create index on public.sessions (starts_at);
-- groups: null follows every group, an empty list follows none.
create table public.devices (
  token text primary key check (length(token) between 20 and 500),
  groups text[] check (cardinality(groups) <= 50),
  updated_at timestamptz not null default now()
);

alter table public.training_status enable row level security;
alter table public.status_events enable row level security;
alter table public.sessions enable row level security;
alter table public.devices enable row level security;
revoke all on public.training_status, public.status_events, public.sessions, public.devices from anon, authenticated;
grant all on public.training_status, public.status_events, public.sessions, public.devices to service_role;
grant select on public.training_status, public.sessions to anon;
create policy "app reads status" on public.training_status for select to anon using (true);
create policy "app reads sessions" on public.sessions for select to anon using (true);

create function public.register_device(p_token text, p_groups text[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.devices (token, groups) values (p_token, p_groups)
  on conflict (token) do update set groups = excluded.groups, updated_at = now();
$$;
revoke all on function public.register_device from public, authenticated;
grant execute on function public.register_device to anon;

create function public.replace_sessions(p_sessions jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  delete from public.sessions where uid not in (select x->>'uid' from jsonb_array_elements(p_sessions) x);
  insert into public.sessions
    select * from jsonb_to_recordset(p_sessions) as t(uid text, title text, group_name text, location text, starts_at timestamptz, ends_at timestamptz)
  on conflict (uid) do update set title = excluded.title, group_name = excluded.group_name,
    location = excluded.location, starts_at = excluded.starts_at, ends_at = excluded.ends_at;
end $$;

create function public.save_status(p_state text, p_label text, p_trainer_updated_at timestamptz, p_failures int, p_changed boolean) returns void
language plpgsql set search_path = '' as $$
begin
  if p_changed then
    insert into public.status_events (previous_state, state, label)
      select state, p_state, p_label from public.training_status where id = 1;
  end if;
  insert into public.training_status (id, state, label, trainer_updated_at, failures)
    values (1, p_state, p_label, p_trainer_updated_at, p_failures)
  on conflict (id) do update set state = excluded.state, label = excluded.label,
    trainer_updated_at = excluded.trainer_updated_at, failures = excluded.failures, checked_at = now(),
    changed_at = case when p_changed then now() else public.training_status.changed_at end;
end $$;

-- The schedule and the checker share a random secret that lives only in Vault.
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'checker_secret');
create function public.is_checker_secret(p_secret text) returns boolean
language sql security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'checker_secret' and decrypted_secret = p_secret);
$$;
revoke all on function public.replace_sessions, public.save_status, public.is_checker_secret from public, anon, authenticated;
grant execute on function public.replace_sessions, public.save_status, public.is_checker_secret to service_role;
