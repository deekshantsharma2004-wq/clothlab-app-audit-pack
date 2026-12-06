-- ClothLab order RPCs (Supabase / Postgres) — RUN AFTER supabase/schema.sql,
-- in the founder's own Supabase project only. NOT connected; no keys here.
-- UNVERIFIED-live: this file has never run against a live project. It becomes
-- real only after: schema.sql -> this file -> catalogue seed -> leak test
-- PASS (scripts/leak-test.mjs) on the founder's project.
--
-- Why RPCs (audit C-03 / H-14 / H-15):
--   Clients have NO direct INSERT/UPDATE on orders/order_lines. Every order
--   write flows through these SECURITY DEFINER functions, which:
--     * resolve prices from the catalogue tables (client prices ignored),
--     * recompute totals with the locked pricing rules (pricing.ts parity:
--       XtraSaver at regular >= Rs 499, small-order fee Rs 30 when
--       post-saving < Rs 198, FLAT 50% on first 3 NON-CANCELLED orders,
--       best single saving wins — XtraSaver > promo > offer on ties,
--       never stacked; cancelled orders never consume an offer slot),
--     * force status='new' on creation,
--     * enforce the H-14 transition map + final-bill window + money locks
--       (also enforced again by the guard_order_update trigger),
--     * are idempotent on idempotency_key (double-tap / retry = one order),
--     * write order_status_history + audit_log rows for every change.
--
-- Client contract (Lane L2 orderContract.ts was not present when this lane
-- ran; payload below is the contract — L2 must match it or update BOTH):
--   create_order(p_payload jsonb) where p_payload = {
--     "lines": [ { "item_id": "<items.id uuid>", "variant_name": "M"?,
--                  "qty": 2 } ],
--       -- fallback line shape (app basket parity, also accepted):
--       -- { "service_slug": "wash-and-iron", "item_name": "Shirt",
--       --   "group_name": null, "variant_name": null, "qty": 2 }
--     "slot":    { "date": "2026-12-07", "window": "10 AM – 12 PM" },
--     "address": { "line": "12, Vaishali Nagar, Jaipur", "pin": "302021" },
--       -- "address" may also be a plain string (pin then null)
--     "promo_code": "WELCOME10" | null,
--     "idempotency_key": "<client-generated unique string, 8..128 chars>",
--     "payment_method": "cash-on-delivery" | "upi-on-delivery" (optional,
--       default upi-on-delivery; payment is ALWAYS collected on delivery)
--   }
--   Returns jsonb: { id, code, status, regular_total, saving_amount,
--   saving_label, small_order_fee, estimated_total, promo_code,
--   offer_first3, pickup_date, pickup_slot, version, idempotent_replay }
--
--   transition_order_status(p_order_id uuid, p_to_status text,
--     p_expected_version int, p_note text default null,
--     p_final_total int default null, p_payment_method text default null,
--     p_counted jsonb default null)
--     p_counted (M-10 partner counting) = [ { "line_id": uuid,
--       "counted_qty": int } ] — pieces counted, NEVER rupees. Final bill
--       stays admin-confirmed via p_final_total in the confirmed/picked-up
--       window only.
--   Returns jsonb: { id, code, status, final_total, version }
--
-- Caller rules (checked inside, defence in depth with RLS + trigger):
--   * create_order: authenticated customer with a profiles row only.
--   * transition: customer may only CANCEL own order from new/confirmed;
--     partner may only move own assigned orders forward (picked-up via
--     counting, out-for-delivery, delivered) and record counted pieces;
--     admin (admin_users) may do any legal transition + final bill.
--   * p_expected_version must equal the order's current version, else the
--     call fails as a stale write (M-11). Pass the version you last read.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- create_order
-- ---------------------------------------------------------------------------
create or replace function create_order(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_idem text := nullif(trim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_existing orders%rowtype;
  v_lines jsonb := p_payload->'lines';
  v_line jsonb;
  v_item items%rowtype;
  v_service services%rowtype;
  v_variant jsonb;
  v_qty int;
  v_base int;
  v_xtra int;
  v_regular int := 0;
  v_xtra_total int := 0;
  v_xtra_applied boolean;
  v_xtra_saving int := 0;
  v_offer_saving int := 0;
  v_promo_saving int := 0;
  v_promo promos%rowtype;
  v_promo_code text := nullif(upper(trim(coalesce(p_payload->>'promo_code', ''))), '');
  v_eligible boolean := false;
  v_live_count int;
  v_winner text := null;
  v_saving int := 0;
  v_label text := 'No saving applied';
  v_subtotal int;
  v_fee int := 0;
  v_estimated int;
  v_pickup_date date;
  v_pickup_slot text := nullif(trim(coalesce(p_payload #>> '{slot,window}', '')), '');
  v_address text;
  v_pin text;
  v_payment text := coalesce(nullif(trim(coalesce(p_payload->>'payment_method', '')), ''), 'upi-on-delivery');
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_now_ist time := (now() at time zone 'Asia/Kolkata')::time;
  v_slot_start time;
  v_code text;
  v_order_id uuid;
  v_attempt int := 0;
  v_resolved jsonb := '[]'::jsonb;
  v_applied int;
begin
  -- Auth: logged-in customer with a profile (identity bridge, schema.sql).
  if v_uid is null then
    raise exception 'login required to place an order';
  end if;
  if not exists (select 1 from profiles p where p.id = v_uid) then
    raise exception 'profile missing for caller — complete OTP signup first';
  end if;

  -- Idempotency key is mandatory (race skill: retries must not duplicate).
  if v_idem is null or length(v_idem) < 8 or length(v_idem) > 128 then
    raise exception 'idempotency_key must be 8..128 characters';
  end if;
  select * into v_existing from orders
   where idempotency_key = v_idem and customer_id = v_uid;
  if found then
    return jsonb_build_object(
      'id', v_existing.id, 'code', v_existing.code, 'status', v_existing.status,
      'regular_total', v_existing.regular_total, 'saving_amount', v_existing.saving_amount,
      'saving_label', v_existing.saving_label, 'small_order_fee', v_existing.small_order_fee,
      'estimated_total', v_existing.estimated_total, 'promo_code', v_existing.promo_code,
      'offer_first3', v_existing.offer_first3, 'pickup_date', v_existing.pickup_date,
      'pickup_slot', v_existing.pickup_slot, 'version', v_existing.version,
      'idempotent_replay', true);
  end if;
  -- Same key under a different customer = collision/abuse; reject loudly.
  if exists (select 1 from orders where idempotency_key = v_idem) then
    raise exception 'idempotency_key already used';
  end if;

  -- Lines: 1..50 entries, each resolved against the catalogue. Any unknown
  -- or hidden item rejects the WHOLE order (never partial, never guessed).
  if v_lines is null or jsonb_typeof(v_lines) <> 'array'
     or jsonb_array_length(v_lines) < 1 or jsonb_array_length(v_lines) > 50 then
    raise exception 'lines must be an array of 1..50 items';
  end if;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_qty := nullif(trim(coalesce(v_line->>'qty', '')), '')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'qty must be a whole number between 1 and 99';
    end if;

    if nullif(trim(coalesce(v_line->>'item_id', '')), '') is not null then
      select * into v_item from items where id = (v_line->>'item_id')::uuid;
      if not found then
        raise exception 'unknown item_id %', v_line->>'item_id';
      end if;
    else
      -- Basket-parity fallback: resolve by service + group + name.
      select * into v_item from items
       where service_slug = v_line->>'service_slug'
         and name = v_line->>'item_name'
         and coalesce(group_name, '') = coalesce(v_line->>'group_name', '');
      if not found then
        raise exception 'item no longer available: % / %', v_line->>'service_slug', v_line->>'item_name';
      end if;
    end if;

    select * into v_service from services where slug = v_item.service_slug;
    if not found or v_service.visible <> true then
      raise exception 'service not available: %', v_item.service_slug;
    end if;

    -- Variant pricing: when the item has variants, variant_name is required
    -- and prices come from the variant, never from the client.
    if jsonb_array_length(coalesce(v_item.variants, '[]'::jsonb)) > 0 then
      if nullif(trim(coalesce(v_line->>'variant_name', '')), '') is null then
        raise exception 'variant_name required for item %', v_item.name;
      end if;
      select elem into v_variant
        from jsonb_array_elements(v_item.variants) elem
       where elem->>'name' = v_line->>'variant_name'
       limit 1;
      if v_variant is null then
        raise exception 'unknown variant % for item %', v_line->>'variant_name', v_item.name;
      end if;
      v_base := (v_variant->>'price')::int;
      v_xtra := nullif(v_variant->>'xtraPrice', '')::int;
    else
      v_base := v_item.price;
      v_xtra := v_item.xtra_price;
    end if;
    if v_base is null or v_base < 0 or (v_xtra is not null and (v_xtra < 0 or v_xtra > v_base)) then
      raise exception 'catalogue price error for item % — contact support', v_item.name;
    end if;

    v_regular := v_regular + v_base * v_qty;
    v_xtra_total := v_xtra_total + coalesce(v_xtra, v_base) * v_qty;
    v_resolved := v_resolved || jsonb_build_object(
      'service_slug', v_item.service_slug,
      'item_name', v_item.name,
      'group_name', v_item.group_name,
      'variant_name', nullif(trim(coalesce(v_line->>'variant_name', '')), ''),
      'unit', v_service.unit,
      'qty', v_qty,
      'base_price', v_base,
      'xtra_price', v_xtra);
  end loop;

  -- Slot validation (slots.ts parity: 5 windows, IST, 60-min lead, +4 days).
  begin
    v_pickup_date := (p_payload #>> '{slot,date}')::date;
  exception when others then
    raise exception 'slot.date must be YYYY-MM-DD';
  end;
  if v_pickup_slot not in ('10 AM – 12 PM','12 PM – 2 PM','2 PM – 4 PM','4 PM – 6 PM','6 PM – 8 PM') then
    raise exception 'invalid pickup window %', coalesce(v_pickup_slot, '(missing)');
  end if;
  if v_pickup_date < v_today_ist then
    raise exception 'pickup date is in the past';
  end if;
  if v_pickup_date > v_today_ist + 4 then
    raise exception 'pickup can be booked at most 4 days ahead';
  end if;
  if v_pickup_date = v_today_ist then
    v_slot_start := case v_pickup_slot
      when '10 AM – 12 PM' then time '10:00'
      when '12 PM – 2 PM'  then time '12:00'
      when '2 PM – 4 PM'   then time '14:00'
      when '4 PM – 6 PM'   then time '16:00'
      when '6 PM – 8 PM'   then time '18:00'
    end;
    if v_slot_start < v_now_ist + interval '60 minutes' then
      raise exception 'that pickup slot is no longer available — choose a new slot';
    end if;
  end if;

  -- Address: object {line, pin} or plain string. PIN, when given, is 6 digits.
  if jsonb_typeof(p_payload->'address') = 'string' then
    v_address := nullif(trim(p_payload->>'address'), '');
    v_pin := null;
  else
    v_address := nullif(trim(coalesce(p_payload #>> '{address,line}', '')), '');
    v_pin := nullif(trim(coalesce(p_payload #>> '{address,pin}', '')), '');
  end if;
  if v_address is null then
    raise exception 'pickup address is required';
  end if;
  if v_pin is not null and v_pin !~ '^[0-9]{6}$' then
    raise exception 'PIN must be 6 digits';
  end if;
  if v_payment not in ('cash-on-delivery','upi-on-delivery') then
    raise exception 'payment_method must be cash-on-delivery or upi-on-delivery (pay on delivery)';
  end if;

  -- Locked pricing (pricing.ts parity). Offer eligibility counts prior
  -- NON-CANCELLED, non-deleted, non-offerExcluded orders (positional rule).
  select count(*) into v_live_count from orders
   where customer_id = v_uid and deleted = false
     and status <> 'cancelled' and offer_excluded = false;
  v_eligible := v_live_count < 3;

  v_xtra_applied := v_regular >= 499;
  v_xtra_saving := case when v_xtra_applied then greatest(0, v_regular - v_xtra_total) else 0 end;
  v_offer_saving := case when v_eligible then round(v_regular / 2.0)::int else 0 end;

  if v_promo_code is not null then
    select * into v_promo from promos
     where code = v_promo_code and active = true
       and (valid_from is null or valid_from <= v_today_ist)
       and (valid_to is null or valid_to >= v_today_ist);
    if found and v_promo.pct between 1 and 90 then
      v_promo_saving := round(v_regular * v_promo.pct / 100.0)::int;
    else
      v_promo_code := null; -- unknown/inactive promo silently earns nothing
    end if;
  end if;

  -- Best single saving wins; strictly-greater replaces, so ties keep the
  -- earlier candidate: XtraSaver > promo > offer. Never stacked.
  if v_xtra_saving > v_saving then v_saving := v_xtra_saving; v_winner := 'xtraSaver'; end if;
  if v_promo_saving > v_saving then v_saving := v_promo_saving; v_winner := 'promo'; end if;
  if v_offer_saving > v_saving then v_saving := v_offer_saving; v_winner := 'offer'; end if;
  v_label := case v_winner
    when 'xtraSaver' then 'XtraSaver applied'
    when 'promo' then 'Promo ' || v_promo_code || ' applied'
    when 'offer' then 'FLAT 50% OFF (first 3 orders) applied'
    else 'No saving applied' end;

  v_subtotal := v_regular - v_saving;
  v_fee := case when v_subtotal < 198 then 30 else 0 end;
  v_estimated := v_subtotal + v_fee;

  -- Insert order (status forced 'new') with a non-sequential code; retry on
  -- the astronomically unlikely code collision.
  loop
    v_attempt := v_attempt + 1;
    v_code := generate_order_code();
    begin
      insert into orders (
        code, idempotency_key, customer_id, status,
        regular_total, saving_amount, saving_label, small_order_fee,
        estimated_total, promo_code, offer_first3, offer_excluded,
        pickup_date, pickup_slot, address, pin, payment_method)
      values (
        v_code, v_idem, v_uid, 'new',
        v_regular, v_saving, v_label, v_fee,
        v_estimated, v_promo_code, v_eligible, false,
        v_pickup_date, v_pickup_slot, v_address, v_pin, v_payment)
      returning id into v_order_id;
      exit;
    exception when unique_violation then
      -- Idempotency race: a parallel retry won. Return the winner's order.
      select * into v_existing from orders
       where idempotency_key = v_idem and customer_id = v_uid;
      if found then
        return jsonb_build_object(
          'id', v_existing.id, 'code', v_existing.code, 'status', v_existing.status,
          'regular_total', v_existing.regular_total, 'saving_amount', v_existing.saving_amount,
          'saving_label', v_existing.saving_label, 'small_order_fee', v_existing.small_order_fee,
          'estimated_total', v_existing.estimated_total, 'promo_code', v_existing.promo_code,
          'offer_first3', v_existing.offer_first3, 'pickup_date', v_existing.pickup_date,
          'pickup_slot', v_existing.pickup_slot, 'version', v_existing.version,
          'idempotent_replay', true);
      end if;
      if v_attempt >= 5 then raise; end if;
    end;
  end loop;

  -- Lines with price snapshots. applied_price = xtra only when XtraSaver won.
  for v_line in select * from jsonb_array_elements(v_resolved) loop
    v_applied := case when v_winner = 'xtraSaver'
                      then coalesce((v_line->>'xtra_price')::int, (v_line->>'base_price')::int)
                      else (v_line->>'base_price')::int end;
    insert into order_lines (
      order_id, service_slug, item_name, group_name, variant_name,
      unit, qty, base_price, xtra_price, applied_price, line_total)
    values (
      v_order_id, v_line->>'service_slug', v_line->>'item_name',
      v_line->>'group_name', v_line->>'variant_name',
      v_line->>'unit', (v_line->>'qty')::int, (v_line->>'base_price')::int,
      (v_line->>'xtra_price')::int, v_applied,
      v_applied * (v_line->>'qty')::int);
  end loop;

  insert into order_status_history (order_id, status, note)
  values (v_order_id, 'new', 'Order placed');

  if v_winner = 'offer' then
    insert into offer_redemptions (customer_id, order_id) values (v_uid, v_order_id)
    on conflict (order_id) do nothing;
  end if;

  insert into audit_log (actor, action, detail)
  values ('customer:' || v_uid::text, 'order_placed',
          v_code || ' regular=' || v_regular || ' saving=' || v_saving ||
          ' (' || v_label || ') fee=' || v_fee || ' estimated=' || v_estimated);

  return jsonb_build_object(
    'id', v_order_id, 'code', v_code, 'status', 'new',
    'regular_total', v_regular, 'saving_amount', v_saving,
    'saving_label', v_label, 'small_order_fee', v_fee,
    'estimated_total', v_estimated, 'promo_code', v_promo_code,
    'offer_first3', v_eligible, 'pickup_date', v_pickup_date,
    'pickup_slot', v_pickup_slot, 'version', 1,
    'idempotent_replay', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- transition_order_status — the single status/money mutation path (H-14).
-- ---------------------------------------------------------------------------
create or replace function transition_order_status(
  p_order_id uuid,
  p_to_status text,
  p_expected_version int,
  p_note text default null,
  p_final_total int default null,
  p_payment_method text default null,
  p_counted jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order orders%rowtype;
  v_is_admin boolean := false;
  v_partner_id uuid;
  v_is_owner boolean := false;
  v_is_assigned_partner boolean := false;
  v_count jsonb;
  v_counted_qty int;
begin
  if v_uid is null then
    raise exception 'login required';
  end if;
  if p_to_status not in ('new','confirmed','picked-up','processing','ready','out-for-delivery','delivered','cancelled') then
    raise exception 'unknown status %', p_to_status;
  end if;
  if p_final_total is not null and p_final_total < 0 then
    raise exception 'final_total cannot be negative';
  end if;
  if p_payment_method is not null and p_payment_method not in ('cash-on-delivery','upi-on-delivery') then
    raise exception 'payment_method must be cash-on-delivery or upi-on-delivery';
  end if;

  -- Lock the row: concurrent transitions serialise here (race skill).
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'order not found';
  end if;
  if v_order.deleted then
    raise exception 'order not found';
  end if;
  if p_expected_version is null or p_expected_version <> v_order.version then
    raise exception 'stale write: expected version % but order is at % — reload and retry',
      coalesce(p_expected_version::text, '(none)'), v_order.version;
  end if;

  v_is_admin := exists (select 1 from admin_users a where a.id = v_uid);
  v_partner_id := current_partner_id();
  v_is_owner := v_order.customer_id = v_uid;
  v_is_assigned_partner := v_partner_id is not null and v_order.partner_id = v_partner_id;

  -- Role gates (trigger re-checks the transition itself).
  if not v_is_admin then
    if v_is_owner then
      -- Customers may only cancel their own pre-pickup order. No money edits.
      if not (p_to_status = 'cancelled' and v_order.status in ('new','confirmed')
              and p_final_total is null and p_counted is null) then
        raise exception 'customers can only cancel a pre-pickup order';
      end if;
    elsif v_is_assigned_partner then
      -- Partners move assigned jobs forward + record counts. No final bill
      -- (admin confirms), no cancel, no backward jumps.
      if p_final_total is not null then
        raise exception 'partners record counted pieces; admin confirms the final bill';
      end if;
      if not (
        (v_order.status = 'confirmed'        and p_to_status = 'picked-up') or
        (v_order.status = 'ready'            and p_to_status = 'out-for-delivery') or
        (v_order.status = 'out-for-delivery' and p_to_status = 'delivered') or
        (p_to_status = v_order.status and p_counted is not null)
      ) then
        raise exception 'partner cannot move % -> %', v_order.status, p_to_status;
      end if;
    else
      raise exception 'not your order';
    end if;
  end if;

  -- M-10: counted pieces per line (counts, never rupees).
  if p_counted is not null then
    if jsonb_typeof(p_counted) <> 'array' then
      raise exception 'p_counted must be an array of {line_id, counted_qty}';
    end if;
    for v_count in select * from jsonb_array_elements(p_counted) loop
      v_counted_qty := nullif(trim(coalesce(v_count->>'counted_qty', '')), '')::int;
      if v_counted_qty is null or v_counted_qty < 0 or v_counted_qty > 99 then
        raise exception 'counted_qty must be a whole number between 0 and 99';
      end if;
      update order_lines set counted_qty = v_counted_qty
       where id = (v_count->>'line_id')::uuid and order_id = p_order_id;
      if not found then
        raise exception 'counted line % does not belong to this order', v_count->>'line_id';
      end if;
    end loop;
  end if;

  update orders set
    status = p_to_status,
    final_total = coalesce(p_final_total, final_total),
    payment_method = coalesce(p_payment_method, payment_method),
    cancel_reason = case when p_to_status = 'cancelled' then coalesce(p_note, cancel_reason) else cancel_reason end
  where id = p_order_id and version = p_expected_version
  returning * into v_order;
  if not found then
    raise exception 'stale write — reload and retry';
  end if;

  insert into order_status_history (order_id, status, note)
  values (p_order_id, p_to_status, p_note);

  insert into audit_log (actor, action, detail)
  values (
    case when v_is_admin then 'admin:' || v_uid::text
         when v_is_assigned_partner then 'partner:' || v_partner_id::text
         else 'customer:' || v_uid::text end,
    case when p_final_total is not null then 'final_bill_change' else 'status_change' end,
    v_order.code || ' -> ' || p_to_status ||
    case when p_final_total is not null then ' final_total=' || p_final_total else '' end ||
    case when p_note is not null then ' (' || p_note || ')' else '' end);

  return jsonb_build_object(
    'id', v_order.id, 'code', v_order.code, 'status', v_order.status,
    'final_total', v_order.final_total, 'version', v_order.version);
end;
$$;

-- RPCs are callable by logged-in users only; anon gets nothing. RLS +
-- in-function checks still apply (SECURITY DEFINER bypasses RLS, hence the
-- explicit auth.uid()/ownership checks above — never remove them).
revoke execute on function create_order(jsonb) from public, anon;
grant execute on function create_order(jsonb) to authenticated;
revoke execute on function transition_order_status(uuid, text, int, text, int, text, jsonb) from public, anon;
grant execute on function transition_order_status(uuid, text, int, text, int, text, jsonb) to authenticated;
revoke execute on function generate_order_code() from public, anon;
revoke execute on function is_admin() from public, anon;
revoke execute on function current_partner_id() from public, anon;
