-- Apply once to the approved Drive Supabase project, before enabling assisted mode.
begin;
create table public.de_miami_requests (
  id uuid primary key,
  kind text not null check (kind in ('inquiry','garage')),
  created_at timestamptz not null default now(),
  market text not null default 'miami' check (market = 'miami'),
  supplier_key text,
  listing_slug text,
  check ((supplier_key is null) = (listing_slug is null)),
  payload jsonb not null check (payload ? 'email'),
  garage_key text unique,
  assigned_owner text,
  status text not null default 'new' check (status in
    ('new','checking','quoted','handed_off','unfilled','closed')),
  first_response_at timestamptz,
  resolution text,
  revision integer not null default 0,
  check ((kind = 'garage' and garage_key is not null) or
    (kind = 'inquiry' and assigned_owner is not null and garage_key is null))
);
create index de_miami_address_time on public.de_miami_requests ((payload->>'email'),created_at);
create table public.de_miami_history (
  request_id uuid references public.de_miami_requests on delete cascade,
  changed_at timestamptz not null default now(),
  status text not null,
  assigned_owner text,
  first_response_at timestamptz
);
create table public.de_miami_mail (
  request_id uuid references public.de_miami_requests on delete cascade,
  target text check (target in ('guest','staff')),
  state text not null default 'queued' check (state in ('queued','sending','sent','failed')),
  claimed_at timestamptz,
  attempts integer not null default 0,
  provider_id text,
  primary key (request_id,target)
);

-- Count claims in the same transaction as the conditional update. A timeout
-- after a successful send must also count toward the scheduled retry limit.
create function public.de_miami_count_claim() returns trigger language plpgsql
set search_path = '' as $claim$
begin
  new.attempts := old.attempts + 1;
  return new;
end;
$claim$;
create trigger de_miami_claim before update of claimed_at on public.de_miami_mail
  for each row when (new.state = 'sending') execute function public.de_miami_count_claim();

create function public.de_miami_record() returns trigger language plpgsql
set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(new.payload->>'email'));
    if (select count(*) from public.de_miami_requests
        where payload->>'email' = new.payload->>'email'
        and created_at > now() - interval '1 hour') > 5 then
      raise exception 'Too many requests' using errcode = 'P0429';
    end if;
    insert into public.de_miami_mail(request_id,target) values (new.id,'guest');
    if new.kind = 'inquiry' then
      insert into public.de_miami_mail(request_id,target) values (new.id,'staff');
    end if;
  end if;
  if new.kind = 'inquiry' then
    insert into public.de_miami_history(request_id,status,assigned_owner,first_response_at)
      values (new.id,new.status,new.assigned_owner,new.first_response_at);
  end if;
  return new;
end;
$$;
create trigger de_miami_record after insert or update of status,assigned_owner,first_response_at
  on public.de_miami_requests for each row execute function public.de_miami_record();

create view public.de_miami_queue with (security_invoker = true) as
select r.id,r.kind,r.created_at,r.revision,r.status,r.assigned_owner,r.first_response_at,r.supplier_key,r.listing_slug,
       r.kind = 'inquiry' and r.first_response_at is null and r.status not in ('unfilled','closed') as unanswered,
       r.payload->>'start' as pickup_date,r.payload->>'end' as return_date,
       r.payload->>'carId' as car_id,r.payload->>'source' as source,
       guest.state as guest_notice,staff.state as staff_notice
from public.de_miami_requests r join public.de_miami_mail guest
  on guest.request_id = r.id and guest.target = 'guest'
left join public.de_miami_mail staff on staff.request_id = r.id and staff.target = 'staff';

alter table public.de_miami_requests enable row level security;
alter table public.de_miami_mail enable row level security;
alter table public.de_miami_history enable row level security;
revoke all on public.de_miami_requests,public.de_miami_history,public.de_miami_mail,
  public.de_miami_queue from public,anon,authenticated,service_role;
revoke all on function public.de_miami_record(), public.de_miami_count_claim() from public,anon,authenticated,service_role;
grant select,insert,update on public.de_miami_requests,public.de_miami_mail to service_role;
grant select,insert on public.de_miami_history to service_role;
grant select on public.de_miami_queue to service_role;
commit;
