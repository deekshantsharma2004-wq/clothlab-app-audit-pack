-- ClothLab backend schema (Supabase / Postgres) — for the founder's OWN account.
-- NOT connected. No keys. Run only inside the founder's own Supabase project
-- (SQL Editor → paste this whole file → Run). Safe to re-run: tables use
-- IF NOT EXISTS, new columns use ADD COLUMN IF NOT EXISTS, policies are
-- dropped-and-recreated, indexes use IF NOT EXISTS.
--
-- RUN ORDER (connect time, founder's project only):
--   1. This file (supabase/schema.sql) — tables, guards, RLS, grants.
--   2. supabase/order_rpc.sql — create_order + transition RPCs (the ONLY
--      client order-write path; see C-03 below). schema.sql references it;
--      SQL files cannot reliably include each other in the Supabase editor,
--      so run order_rpc.sql immediately after this file, in the same session.
--   3. Seed services/items from src/data/catalogue.json (price source of
--      truth until admin CRUD is live).
--   4. Run scripts/leak-test.mjs with two test users — launch BLOCKER.
-- SQL in this file has NOT been executed against a live Supabase project
-- (none is connected). Treat every behaviour below as UNVERIFIED-live until
-- the leak test passes on the founder's project.
--
-- Security model (backend_best_stack_saas skill + BugHunter IDOR/business-
-- logic/race skills applied defensively to OUR schema only):
--   * Row Level Security ENABLED + FORCED on every table. Customers see only
--     their own rows. Catalogue is public-read (visible rows only). Orders
--     are owner-only. Leak test = launch BLOCKER (scripts/leak-test.mjs).
--   * C-03 FIX: clients have NO INSERT/UPDATE/DELETE on orders/order_lines.
--     Orders are created ONLY by the SECURITY DEFINER RPC create_order
--     (supabase/order_rpc.sql), which resolves every line against the
--     catalogue tables, recomputes totals server-side (XtraSaver >= Rs 499,
--     small-order fee Rs 30 when post-saving < Rs 198, FLAT 50% first 3
--     non-cancelled orders, best single saving wins, never stacked), forces
--     status='new', and is idempotent on idempotency_key. Client-supplied
--     prices/totals/status are never trusted (business-logic: server must
--     reject bad bookings and recheck money math server-side).
--   * H-14 FIX: status flow is enforced in the database by the
--     guard_order_update trigger (new -> confirmed -> picked-up ->
--     processing -> ready -> out-for-delivery -> delivered; cancelled only
--     from new/confirmed, i.e. pre-pickup). final_total is writable only in
--     the confirmed/picked-up window; delivered/cancelled lock money fields.
--     App mirror: src/lib/store.ts ALLOWED_TRANSITIONS + transitionOrderStatus.
--     (Task wording picked_up/cleaning/out_for_delivery = picked-up/
--     processing/out-for-delivery here — hyphenated values are what the app
--     already uses; do not rename without an app migration.)
--   * H-15 FIX (identity bridge): partners table + partner policies exist;
--     sessions.role allows 'partner'; orders.partner_id FKs to partners.
--     CONNECT-TIME IDENTITY STEPS (founder, in his Supabase project):
--       a. Enable Supabase Auth phone OTP. On first successful OTP verify,
--          Supabase creates auth.users row; the app MUST upsert
--          profiles(id = auth.uid(), phone = verified phone) before any
--          order RPC call — create_order rejects callers with no profile.
--       b. Phone -> auth.uid mapping lives ONLY in profiles.phone (unique).
--          Never key orders by raw phone server-side; orders.customer_id is
--          profiles.id (= auth.uid()). Local pilot keys by phone string;
--          that mapping must be replaced at connect (see store.ts header).
--       c. Partner logins: create auth.users for each partner, then insert
--          partners(auth_user_id = that uid, phone, full_name, active=true).
--          Partner RLS keys off partners.auth_user_id = auth.uid().
--       d. Admins: insert admin_users(id = auth.uid(), email, role) and set
--          app_metadata.role='admin' + enable TOTP (2FA) BEFORE real data.
--       e. The sessions table mirrors local pilot sessions for migration
--          only; at connect, prefer Supabase Auth JWTs. Do not mint roles
--          client-side.
--   * Money is INTEGER rupees everywhere (never float). CHECK constraints
--     reject negative money, xtra_price > price (M-29), saving_amount >
--     regular_total (M-29) and wrong line math at the database itself.
--     A deferred reconciliation trigger verifies sum(lines) = order totals
--     at commit (see check_order_reconciliation).
--   * OTP codes are stored HASHED only (HMAC-SHA256, server secret).
--     Plaintext OTP never touches the database, logs or URLs.
--   * Admin/service operations run server-side with the service key (which
--     bypasses RLS) — the service key NEVER ships in the app. Admin accounts
--     are 2FA-ready (admin_users.totp_enabled). Wrong role seeing admin =
--     BLOCKER.
--   * H-12 FIX: audit_log is append-only (UPDATE/DELETE revoked for anon,
--     authenticated AND service_role; hash chain prev_hash/entry_hash via
--     trigger). The schema owner (postgres) can still alter it — protect
--     that login; export audit rows before any retention purge. Retention:
--     NO automatic purge is defined here; founder must set a written
--     retention period before launch (local pilot keeps newest 5000 rows —
--     see store.ts AUDIT_MAX_ENTRIES; server keeps everything until then).
--   * H-06 retention (account deletion): profile/addresses/sessions are
--     deleted; order rows keep code/status/lines/totals/dates as business
--     records with customer PII anonymised (name/phone/address removed —
--     server: customer_id set to a tombstone profile, address/pin nulled by
--     the deletion RPC at connect time; local pilot: store.ts
--     deleteAccount). Audit rows are retained (append-only) with actor
--     stored as role/id, never raw phone — see audit_log comment. Exact
--     customer-facing wording must match legal.tsx (L4/L5 lanes).
--
-- Leak test (scripts/leak-test.mjs — runnable harness, PLAN-ONLY until it
-- passes on the founder's connected project; exits 2 unconfigured):
--   1. As anon: catalogue readable, orders/profiles/otps NOT readable,
--      anon INSERT rejected everywhere.
--   2. As customer A: cannot read/update/delete customer B's orders (by id).
--   3. As customer: cannot INSERT tampered orders (Rs 0 / self-delivered),
--      cannot change prices, offers, promos or order status directly.
--   4. Soft-deleted orders invisible to owner reads.
--   5. Admin via service key only on server — never in the app. 2FA-ready.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables (ordered: referenced tables first, so a fresh project runs top-down)
-- ---------------------------------------------------------------------------

create table if not exists services (
  slug text primary key, name text not null, tagline text, card_line text,
  price_from int not null check (price_from >= 0), unit text not null,
  visible boolean not null default true, sort_order int not null default 0
);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  service_slug text not null references services(slug),
  name text not null, group_name text,
  price int not null check (price >= 0),
  xtra_price int check (xtra_price is null or xtra_price >= 0),
  variants jsonb not null default '[]'::jsonb,
  -- M-29: XtraSaver price can never exceed the regular price.
  constraint items_xtra_le_price check (xtra_price is null or xtra_price <= price)
);

create table if not exists profiles (
  id uuid primary key, -- matches auth.users.id
  phone text unique not null check (phone ~ '^[6-9][0-9]{9}$'), -- Indian mobile, 10 digits
  full_name text,
  created_at timestamptz not null default now()
);

-- H-15: partners are first-class identities (own auth login), not a
-- hardcoded 'partner-1' string. orders.partner_id FKs here.
create table if not exists partners (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique, -- matches auth.users.id for the partner login
  phone text unique not null check (phone ~ '^[6-9][0-9]{9}$'),
  full_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id),
  label text not null default 'Home', address text not null, pin text
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  -- L-20: non-sequential codes (CL + random suffix, see generate_order_code).
  -- Digits-only legacy codes (CL000001) still match this pattern.
  code text unique not null check (code ~ '^CL[A-Z0-9]{6,10}$'),
  idempotency_key text unique not null, -- double-tap = one order
  customer_id uuid not null references profiles(id),
  status text not null default 'new'
    check (status in ('new','confirmed','picked-up','processing','ready','out-for-delivery','delivered','cancelled')),
  regular_total int not null check (regular_total >= 0),
  saving_amount int not null default 0 check (saving_amount >= 0), -- rupees saved (offer/XtraSaver/promo — never stacked)
  saving_label text,
  small_order_fee int not null default 0 check (small_order_fee >= 0),
  estimated_total int not null check (estimated_total >= 0),
  final_total int check (final_total is null or final_total >= 0),
  final_bill_approved boolean,
  promo_code text, offer_first3 boolean not null default false,
  offer_excluded boolean not null default false,
  pickup_date date not null, pickup_slot text not null,
  address text not null, pin text,
  partner_id uuid references partners(id), -- H-15: real FK (was loose uuid)
  payment_method text not null default 'upi-on-delivery'
    check (payment_method in ('cash-on-delivery','upi-on-delivery')),
  cancel_reason text,
  -- M-11: optimistic-concurrency version. Writers must match the current
  -- version (WHERE version = expected); guard_order_update bumps it by 1
  -- on every update. A stale writer matches 0 rows / is rejected.
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  -- M-29: a saving can never exceed the basket it discounts.
  constraint orders_saving_le_regular check (saving_amount <= regular_total),
  -- Money identity: estimated = regular - saving + small-order fee.
  constraint orders_estimated_identity check (estimated_total = regular_total - saving_amount + small_order_fee)
);

create table if not exists order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  service_slug text not null, item_name text not null,
  group_name text, -- price snapshot needs group: same item name repeats across groups at different prices
  variant_name text,
  unit text not null, qty int not null check (qty between 1 and 99),
  base_price int not null check (base_price >= 0),
  xtra_price int check (xtra_price is null or xtra_price >= 0),
  applied_price int not null check (applied_price >= 0),
  line_total int not null check (line_total >= 0),
  -- M-10: partner counted pieces per line (counts, never rupees). NULL until
  -- pickup counting. Final bill is derived/confirmed by admin from counts.
  counted_qty int check (counted_qty is null or counted_qty between 0 and 99),
  -- Server-side money recheck: a line total that is not applied_price x qty
  -- is rejected by the database itself, whatever the client sent.
  check (line_total = applied_price * qty),
  -- M-29: snapshot XtraSaver price can never exceed the snapshot base price.
  constraint order_lines_xtra_le_base check (xtra_price is null or xtra_price <= base_price)
  -- Price snapshots: later catalogue price edits never rewrite history.
);

create table if not exists order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders(id),
  status text not null
    check (status in ('new','confirmed','picked-up','processing','ready','out-for-delivery','delivered','cancelled')),
  note text,
  at timestamptz not null default now()
);

create table if not exists promos (
  code text primary key, pct int not null check (pct between 1 and 90),
  active boolean not null default true, valid_from date, valid_to date,
  check (valid_from is null or valid_to is null or valid_to >= valid_from)
);

create table if not exists offer_redemptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id),
  order_id uuid not null unique references orders(id), -- one redemption per order, ever
  created_at timestamptz not null default now()
);

create table if not exists otps (
  phone text primary key check (phone ~ '^[6-9][0-9]{9}$'),
  code_hash text not null, -- HMAC-SHA256 with server secret, never plaintext
  expires_at timestamptz not null,
  -- M-14: hard attempt ceiling in the database (5), not only in app code.
  attempts int not null default 0 check (attempts between 0 and 5),
  last_sent_at timestamptz not null default now()
);

create table if not exists otp_send_log (
  id bigint generated always as identity primary key,
  phone text not null, ip text, sent_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key, -- hashed token only, never the raw token
  customer_id uuid not null references profiles(id),
  -- H-15: 'partner' is a storable role (was customer|admin only).
  role text not null default 'customer' check (role in ('customer','admin','partner')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now() -- multi-session: rows coexist
);

create table if not exists admin_users (
  id uuid primary key, email text unique not null,
  role text not null default 'admin' check (role in ('admin','staff')),
  totp_enabled boolean not null default false -- 2FA must be ON before real customer data
);

create table if not exists audit_log (
  id bigint generated always as identity primary key,
  -- actor stores role/id (e.g. 'admin:<uid>', 'customer:<uid>'), NEVER a raw
  -- phone number — keeps the append-only log free of direct PII (H-06/H-12).
  actor text not null, action text not null, detail text,
  -- H-12 hash chain: entry_hash = SHA256(prev_hash|actor|action|detail|at).
  -- Computed by trg_audit_hash_chain; UPDATE/DELETE revoked below.
  prev_hash text, entry_hash text,
  at timestamptz not null default now()
);

-- Re-run safety for projects created from the older draft of this file:
alter table orders add column if not exists saving_amount int not null default 0;
alter table orders add column if not exists cancel_reason text;
alter table orders add column if not exists updated_at timestamptz not null default now();
alter table orders add column if not exists version int not null default 1;
alter table order_lines add column if not exists group_name text;
alter table order_lines add column if not exists counted_qty int;
alter table audit_log add column if not exists prev_hash text;
alter table audit_log add column if not exists entry_hash text;

-- Re-run constraint upgrades (fresh projects already have these inline;
-- each DO block is a no-op when the constraint already exists).
do $$ begin
  alter table items add constraint items_xtra_le_price check (xtra_price is null or xtra_price <= price);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table orders add constraint orders_saving_le_regular check (saving_amount <= regular_total);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table orders add constraint orders_estimated_identity check (estimated_total = regular_total - saving_amount + small_order_fee);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table order_lines add constraint order_lines_xtra_le_base check (xtra_price is null or xtra_price <= base_price);
exception when duplicate_object then null; end $$;
-- sessions.role: widen to include 'partner' on re-run (drop old auto-named
-- check constraints on role, then add the named one).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'sessions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%role%'
      and conname <> 'sessions_role_check_v2'
  loop
    execute format('alter table sessions drop constraint %I', c.conname);
  end loop;
  begin
    alter table sessions add constraint sessions_role_check_v2 check (role in ('customer','admin','partner'));
  exception when duplicate_object then null;
  end;
end $$;
-- otps.attempts ceiling on re-run.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'otps'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%attempts%'
      and conname <> 'otps_attempts_max5'
  loop
    execute format('alter table otps drop constraint %I', c.conname);
  end loop;
  begin
    alter table otps add constraint otps_attempts_max5 check (attempts between 0 and 5);
  exception when duplicate_object then null;
  end;
end $$;
-- orders.partner_id FK on re-run (fresh projects have it inline).
do $$ begin
  alter table orders add constraint orders_partner_fk foreign key (partner_id) references partners(id);
exception when duplicate_object then null; end $$;
-- orders.code pattern widening on re-run (random-suffix codes, L-20).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'orders'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%CL%'
      and conname <> 'orders_code_format_v2'
  loop
    execute format('alter table orders drop constraint %I', c.conname);
  end loop;
  begin
    alter table orders add constraint orders_code_format_v2 check (code ~ '^CL[A-Z0-9]{6,10}$');
  exception when duplicate_object then null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Indexes (lookups the app actually does: my orders, admin queue, catalogue)
-- ---------------------------------------------------------------------------

create index if not exists idx_services_visible_sort on services (visible, sort_order);
create index if not exists idx_items_service on items (service_slug);
create index if not exists idx_items_service_name on items (service_slug, name);
create index if not exists idx_partners_auth_user on partners (auth_user_id);
create index if not exists idx_addresses_customer on addresses (customer_id);
create index if not exists idx_orders_customer_created on orders (customer_id, created_at desc);
create index if not exists idx_orders_status_created on orders (status, created_at desc);
create index if not exists idx_orders_pickup_date on orders (pickup_date);
create index if not exists idx_orders_partner on orders (partner_id);
create index if not exists idx_order_lines_order on order_lines (order_id);
create index if not exists idx_order_status_history_order on order_status_history (order_id, at);
create index if not exists idx_promos_active on promos (active);
create index if not exists idx_offer_redemptions_customer on offer_redemptions (customer_id, created_at);
create index if not exists idx_otps_expires on otps (expires_at);
create index if not exists idx_otp_send_log_phone_sent on otp_send_log (phone, sent_at desc);
-- M-14: per-IP OTP send lookups (rate limiting) need this index.
create index if not exists idx_otp_send_log_ip_sent on otp_send_log (ip, sent_at desc);
create index if not exists idx_sessions_customer on sessions (customer_id);
create index if not exists idx_sessions_expires on sessions (expires_at);
create index if not exists idx_audit_log_at on audit_log (at desc);

-- ---------------------------------------------------------------------------
-- Helper functions. M-14: every function pins SET search_path = public so a
-- hostile search_path can never redirect unqualified names.
-- ---------------------------------------------------------------------------

create or replace function set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated_at on orders;
create trigger trg_orders_updated_at
  before update on orders
  for each row execute function set_updated_at();

-- A pickup date before today (Asia/Kolkata) is a bad booking — reject it in
-- the database, not only on screen (service_booking_audit).
create or replace function reject_past_pickup() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.pickup_date < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'pickup_date % is in the past', new.pickup_date;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_pickup_not_past on orders;
create trigger trg_orders_pickup_not_past
  before insert on orders
  for each row execute function reject_past_pickup();

-- Is the caller a ClothLab admin? (admin_users.id = auth.uid())
create or replace function is_admin() returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from admin_users a where a.id = auth.uid());
$$;

-- The caller's partner row id, or NULL when the caller is not a partner.
create or replace function current_partner_id() returns uuid
language sql stable set search_path = public as $$
  select p.id from partners p where p.auth_user_id = auth.uid() and p.active = true;
$$;

-- L-20: human-readable but non-sequential order codes: CL + 8 random chars
-- from an unambiguous alphabet (no 0/O/1/I). Uniqueness is enforced by the
-- orders.code UNIQUE constraint; callers retry on collision (create_order).
create or replace function generate_order_code() returns text
language plpgsql set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := gen_random_bytes(8);
  code text := 'CL';
  i int;
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return code;
end;
$$;

-- M-14: profile phone is immutable after insert (it is the OTP identity).
-- Changing phone = new account + support verification, never a self-edit.
create or replace function guard_profile_phone() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.phone is distinct from old.phone then
    raise exception 'profile phone is immutable (profile %) — contact support to change number', old.id;
  end if;
  if new.id is distinct from old.id then
    raise exception 'profile id is immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_phone_immutable on profiles;
create trigger trg_profiles_phone_immutable
  before update on profiles
  for each row execute function guard_profile_phone();

-- H-14: status-flow + money-window guard. Runs on EVERY orders UPDATE
-- (RPC, service key, or any future path) — the database is the last line.
-- Allowed transitions (cancel = pre-pickup only):
--   new -> confirmed | cancelled
--   confirmed -> picked-up | cancelled
--   picked-up -> processing
--   processing -> ready
--   ready -> out-for-delivery
--   out-for-delivery -> delivered
--   delivered / cancelled -> terminal (no status change)
-- Same-status updates (partner assignment, notes) stay allowed subject to
-- the money rules below.
create or replace function guard_order_update() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Ownership can never move.
  if new.customer_id is distinct from old.customer_id then
    raise exception 'order customer_id is immutable';
  end if;
  if new.idempotency_key is distinct from old.idempotency_key then
    raise exception 'order idempotency_key is immutable';
  end if;
  if new.code is distinct from old.code then
    raise exception 'order code is immutable';
  end if;

  -- Soft-delete flag: only admins (or service-role jobs with no auth.uid)
  -- may flip it. Customers/partners can never hide orders.
  if new.deleted is distinct from old.deleted
     and auth.uid() is not null and not is_admin() then
    raise exception 'only admin can change order deleted flag';
  end if;

  -- Status transitions.
  if new.status is distinct from old.status then
    if not (
      (old.status = 'new'              and new.status in ('confirmed','cancelled')) or
      (old.status = 'confirmed'        and new.status in ('picked-up','cancelled')) or
      (old.status = 'picked-up'        and new.status = 'processing') or
      (old.status = 'processing'       and new.status = 'ready') or
      (old.status = 'ready'            and new.status = 'out-for-delivery') or
      (old.status = 'out-for-delivery' and new.status = 'delivered')
    ) then
      raise exception 'illegal order status transition % -> %', old.status, new.status;
    end if;
  end if;

  -- final_total window: writable only while confirmed/picked-up (including
  -- the confirmed -> picked-up counting update itself). Locked afterwards.
  if new.final_total is distinct from old.final_total then
    if old.status not in ('confirmed','picked-up') then
      raise exception 'final_total is writable only in confirmed/picked-up (order is %)', old.status;
    end if;
    if new.status = 'delivered' then
      raise exception 'final_total must be set before delivery, not with it';
    end if;
  end if;

  -- Delivered/cancelled lock ALL money fields forever.
  if old.status in ('delivered','cancelled') then
    if new.regular_total is distinct from old.regular_total
       or new.saving_amount is distinct from old.saving_amount
       or new.saving_label is distinct from old.saving_label
       or new.small_order_fee is distinct from old.small_order_fee
       or new.estimated_total is distinct from old.estimated_total
       or new.final_total is distinct from old.final_total
       or new.promo_code is distinct from old.promo_code
       or new.offer_first3 is distinct from old.offer_first3
       or new.offer_excluded is distinct from old.offer_excluded then
      raise exception 'money fields are locked after %', old.status;
    end if;
  end if;

  -- M-11 optimistic concurrency: reject a writer carrying an older version,
  -- then bump. Correct writers filter WHERE version = <seen version>, so a
  -- stale writer matches 0 rows before this trigger even runs.
  if new.version < old.version then
    raise exception 'stale order write (version % < %)', new.version, old.version;
  end if;
  new.version := old.version + 1;
  return new;
end;
$$;

drop trigger if exists trg_orders_guard_update on orders;
create trigger trg_orders_guard_update
  before update on orders
  for each row execute function guard_order_update();

-- M-29 reconciliation (deferred to commit so order + lines inserted in one
-- transaction are checked together):
--   sum(base_price * qty)  = regular_total
--   sum(line_total)        = regular_total - saving_amount  when XtraSaver
--                            won (applied_price = xtra_price), else
--                            regular_total (promo/offer savings are
--                            order-level, lines stay at base price).
-- An order with zero lines at commit is rejected.
create or replace function check_order_reconciliation() returns trigger
language plpgsql set search_path = public as $$
declare
  oid uuid;
  o orders%rowtype;
  line_count int;
  base_sum int;
  applied_sum int;
  expected_applied int;
begin
  if tg_table_name = 'orders' then
    oid := coalesce(new.id, old.id);
  else
    oid := coalesce(new.order_id, old.order_id);
  end if;
  select * into o from orders where id = oid;
  if not found then
    return coalesce(new, old); -- order itself deleted in same txn; nothing to reconcile
  end if;
  select count(*), coalesce(sum(base_price * qty), 0), coalesce(sum(line_total), 0)
    into line_count, base_sum, applied_sum
    from order_lines where order_id = oid;
  if line_count = 0 then
    raise exception 'order % has no lines', o.code;
  end if;
  if base_sum <> o.regular_total then
    raise exception 'order % lines base sum % <> regular_total %', o.code, base_sum, o.regular_total;
  end if;
  expected_applied := case when o.saving_label = 'XtraSaver applied'
                           then o.regular_total - o.saving_amount
                           else o.regular_total end;
  if applied_sum <> expected_applied then
    raise exception 'order % lines applied sum % <> expected % (label %)', o.code, applied_sum, expected_applied, o.saving_label;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_orders_reconcile on orders;
create constraint trigger trg_orders_reconcile
  after insert or update on orders
  deferrable initially deferred
  for each row execute function check_order_reconciliation();

drop trigger if exists trg_order_lines_reconcile on order_lines;
create constraint trigger trg_order_lines_reconcile
  after insert or update or delete on order_lines
  deferrable initially deferred
  for each row execute function check_order_reconciliation();

-- H-12: audit hash chain. Serialised with an advisory lock so concurrent
-- inserts cannot fork the chain (race-condition skill: check-then-act on
-- "last hash" must be atomic).
create or replace function audit_hash_chain() returns trigger
language plpgsql set search_path = public as $$
declare
  prev text;
begin
  perform pg_advisory_xact_lock(727272);
  select entry_hash into prev from audit_log order by id desc limit 1;
  new.prev_hash := coalesce(prev, 'GENESIS');
  new.entry_hash := encode(
    digest(new.prev_hash || '|' || new.actor || '|' || new.action || '|' ||
           coalesce(new.detail, '') || '|' || coalesce(new.at, now())::text, 'sha256'),
    'hex');
  return new;
end;
$$;

drop trigger if exists trg_audit_hash_chain on audit_log;
create trigger trg_audit_hash_chain
  before insert on audit_log
  for each row execute function audit_hash_chain();

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled AND forced on every table
-- ---------------------------------------------------------------------------

alter table services enable row level security;
alter table items enable row level security;
alter table profiles enable row level security;
alter table partners enable row level security;
alter table addresses enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;
alter table order_status_history enable row level security;
alter table promos enable row level security;
alter table offer_redemptions enable row level security;
alter table otps enable row level security;
alter table otp_send_log enable row level security;
alter table sessions enable row level security;
alter table admin_users enable row level security;
alter table audit_log enable row level security;

alter table services force row level security;
alter table items force row level security;
alter table profiles force row level security;
alter table partners force row level security;
alter table addresses force row level security;
alter table orders force row level security;
alter table order_lines force row level security;
alter table order_status_history force row level security;
alter table promos force row level security;
alter table offer_redemptions force row level security;
alter table otps force row level security;
alter table otp_send_log force row level security;
alter table sessions force row level security;
alter table admin_users force row level security;
alter table audit_log force row level security;

-- ---------------------------------------------------------------------------
-- Policies (drop-and-recreate so this file is safe to re-run)
-- ---------------------------------------------------------------------------

drop policy if exists "catalogue public read" on services;
create policy "catalogue public read" on services
  for select using (visible = true); -- hidden services stay hidden from anon

drop policy if exists "items public read" on items;
create policy "items public read" on items
  for select using (exists (select 1 from services s where s.slug = service_slug and s.visible = true));

-- M-14: profile policies split per command (was one FOR ALL). Phone changes
-- are blocked twice: no UPDATE privilege on the phone column (grants below)
-- AND the guard_profile_phone trigger.
drop policy if exists "own profile" on profiles;
drop policy if exists "own profile read" on profiles;
create policy "own profile read" on profiles
  for select using (auth.uid() = id);
drop policy if exists "own profile insert" on profiles;
create policy "own profile insert" on profiles
  for insert with check (auth.uid() = id);
drop policy if exists "own profile update" on profiles;
create policy "own profile update" on profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
-- No DELETE policy: account deletion runs via a server RPC that anonymises
-- order PII and removes profile/addresses/sessions atomically (H-06).

-- H-15: a partner can read only their own partner row.
drop policy if exists "own partner read" on partners;
create policy "own partner read" on partners
  for select using (auth_user_id = auth.uid());

drop policy if exists "own addresses" on addresses;
create policy "own addresses" on addresses
  for all using (auth.uid() = customer_id) with check (auth.uid() = customer_id);

-- M-14: soft-deleted orders are invisible to customer reads.
drop policy if exists "own orders read" on orders;
create policy "own orders read" on orders
  for select using (auth.uid() = customer_id and deleted = false);

-- H-15/H-13: partners read ONLY orders assigned to them while the job is
-- active (pre-delivery). Delivered/cancelled orders (and their PII) drop
-- out of partner view. No partner INSERT/UPDATE/DELETE policies: status
-- changes go through transition_order_status (order_rpc.sql), which checks
-- assignment + the H-14 transition map.
drop policy if exists "partner assigned orders read" on orders;
create policy "partner assigned orders read" on orders
  for select using (
    partner_id = current_partner_id()
    and deleted = false
    and status in ('confirmed','picked-up','processing','ready','out-for-delivery')
  );

-- C-03: NO client INSERT policy on orders. Order creation is RPC-only
-- (create_order in supabase/order_rpc.sql, SECURITY DEFINER). The old
-- "own orders insert" policy is dropped here so re-running this file on an
-- older draft removes the tamper hole.
drop policy if exists "own orders insert" on orders;
-- No customer/partner UPDATE or DELETE policies on orders either: every
-- mutation flows through RPCs / service key and the guard trigger.

drop policy if exists "own order lines read" on order_lines;
create policy "own order lines read" on order_lines
  for select using (exists (select 1 from orders o where o.id = order_id and o.customer_id = auth.uid() and o.deleted = false));

drop policy if exists "partner assigned lines read" on order_lines;
create policy "partner assigned lines read" on order_lines
  for select using (exists (
    select 1 from orders o
    where o.id = order_id
      and o.partner_id = current_partner_id()
      and o.deleted = false
      and o.status in ('confirmed','picked-up','processing','ready','out-for-delivery')
  ));

-- C-03: NO client INSERT policy on order_lines (was "own order lines insert").
drop policy if exists "own order lines insert" on order_lines;

drop policy if exists "own order history read" on order_status_history;
create policy "own order history read" on order_status_history
  for select using (exists (select 1 from orders o where o.id = order_id and o.customer_id = auth.uid() and o.deleted = false));
-- History rows are written server-side only (no customer INSERT policy).

drop policy if exists "own redemptions read" on offer_redemptions;
create policy "own redemptions read" on offer_redemptions
  for select using (auth.uid() = customer_id);

-- Deliberately NO customer/anon policies on: otps, otp_send_log, sessions,
-- admin_users, audit_log, promos. RLS with no policy = deny for anon and
-- authenticated roles; only the server (service key) can touch them.
-- Promo validation runs inside create_order (best single saving; offer /
-- XtraSaver / promo never stack) — customers never read promos.
-- No customer UPDATE/DELETE on orders or order_lines: status, final-bill and
-- cancellation changes happen via RPCs/admin, and every such change must
-- write an audit_log row (transition_order_status does this).

-- ---------------------------------------------------------------------------
-- Grants (M-14): start from zero, grant only what each role needs. RLS still
-- filters rows; grants are the outer fence. Supabase roles: anon (public
-- key, logged out), authenticated (logged-in JWT), service_role (server).
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select on services, items to anon, authenticated;
grant select on profiles, partners, addresses, orders, order_lines,
  order_status_history, offer_redemptions to authenticated;
grant insert on profiles to authenticated;
-- Column-level: authenticated may update full_name only — phone has NO
-- UPDATE privilege (trigger is the second lock, M-14).
grant update (full_name) on profiles to authenticated;
grant insert, update, delete on addresses to authenticated;
-- Explicit C-03 fence (already covered by the revokes above; stated so the
-- intent survives any future broad grant):
revoke insert, update, delete on orders, order_lines from anon, authenticated;
-- H-12 append-only: nobody below the schema owner can rewrite history.
revoke update, delete on audit_log from anon, authenticated, service_role;
grant select, insert on audit_log to service_role;

-- Backup/restore notes: enable Supabase backups/PITR on the founder project;
-- test restore into a scratch project before launch; the catalogue seed
-- (src/data/catalogue.json) is the price source of truth until admin CRUD
-- is live. Money stays integer rupees end-to-end (paise are never used —
-- every ClothLab price is a whole rupee).
-- NEXT FILE: supabase/order_rpc.sql (create_order + transition_order_status).
