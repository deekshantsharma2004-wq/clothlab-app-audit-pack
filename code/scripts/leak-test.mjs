// RLS leak test — Supabase-ready, RUN ONLY AFTER the founder's Supabase
// project is connected (MED-1, Guardian 2026-12-06; extended M-13,
// 2026-12-06 fix round). Until then this is a PLAN with a runnable harness:
// without env vars it refuses to run and claims nothing.
//
// Required env (founder's own Supabase project, test users only):
//   SUPABASE_URL, SUPABASE_ANON_KEY
//   LEAK_USER_A_JWT, LEAK_USER_B_JWT   (access tokens for two test customers)
//   LEAK_ORDER_B_ID                    (an order id belonging to customer B)
//   LEAK_ORDER_B_DELETED_ID (optional) (a soft-deleted order id of customer B;
//                                       when set, the soft-delete read check
//                                       runs; when unset it is reported SKIP)
//   LEAK_ITEM_ID (optional)            (a real items.id for the RPC happy-path
//                                       check; when unset that check is SKIP)
// Run: node scripts/leak-test.mjs
// Exit 0 = all leak checks passed. Exit 2 = not configured (nothing tested).
// NEVER run against production data with real customer rows.
//
// What PASS must prove (audit C-03 / H-14 / M-13 / M-14):
//   * anon reads catalogue only; anon INSERT rejected everywhere.
//   * customer A cannot read/update/delete customer B's orders (IDOR).
//   * customer cannot INSERT orders/order_lines directly (tamper hole closed):
//     Rs 0 order, self-delivered order, forged totals all rejected.
//   * customer cannot PATCH own order status/totals directly (RPC-only).
//   * soft-deleted orders invisible even to their owner.
//   * create_order RPC recomputes: tampered prices in payload are ignored,
//     unknown items rejected, idempotent replay returns the same order.

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const jwtA = process.env.LEAK_USER_A_JWT;
const jwtB = process.env.LEAK_USER_B_JWT;
const orderB = process.env.LEAK_ORDER_B_ID;
const orderBDeleted = process.env.LEAK_ORDER_B_DELETED_ID;
const itemId = process.env.LEAK_ITEM_ID;

if (!url || !anon || !jwtA || !jwtB || !orderB) {
  console.log('LEAK TEST: NOT RUN — Supabase not connected / env missing. RLS is PLAN-ONLY until this passes on the founder project.');
  console.log('Needed: SUPABASE_URL, SUPABASE_ANON_KEY, LEAK_USER_A_JWT, LEAK_USER_B_JWT, LEAK_ORDER_B_ID');
  console.log('Optional: LEAK_ORDER_B_DELETED_ID (soft-delete check), LEAK_ITEM_ID (RPC happy-path check)');
  process.exit(2);
}

let ok = true;
let skips = 0;
const check = (name, cond, detail) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!cond) ok = false; };
const skip = (name, why) => { skips += 1; console.log(`SKIP ${name} — ${why}`); };
const blocked = (r) => r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
const noRows = (r) => r.status !== 200 || (Array.isArray(r.json) && r.json.length === 0);

async function rest(path, jwt, method = 'GET', body) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: anon,
      Authorization: `Bearer ${jwt ?? anon}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, json, text };
}

async function rpc(name, jwt, args) {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: anon,
      Authorization: `Bearer ${jwt ?? anon}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, json, text };
}

// 1. Anon: catalogue readable, private tables NOT readable, INSERT rejected.
{
  const cat = await rest('services?select=slug&limit=1');
  check('anon can read catalogue', cat.status === 200 && Array.isArray(cat.json) && cat.json.length > 0, `status=${cat.status}`);
  for (const table of ['orders', 'profiles', 'otps', 'addresses', 'partners', 'audit_log']) {
    const r = await rest(`${table}?select=*&limit=1`);
    check(`anon cannot read ${table}`, noRows(r), `status=${r.status} rows=${Array.isArray(r.json) ? r.json.length : 'n/a'}`);
  }
  const anonInsert = await rest('orders', null, 'POST', {
    code: 'CLHACK01', idempotency_key: 'leak-anon-insert-1', status: 'delivered',
    regular_total: 0, estimated_total: 0, pickup_date: '2030-01-01', pickup_slot: '10 AM – 12 PM', address: 'x',
  });
  check('anon cannot INSERT order', blocked(anonInsert), `status=${anonInsert.status}`);
  const anonRpc = await rpc('create_order', null, { p_payload: { lines: [], idempotency_key: 'leak-anon-rpc-1' } });
  check('anon cannot call create_order RPC', anonRpc.status >= 400, `status=${anonRpc.status}`);
}

// 2. Customer A cannot read customer B's order by id (IDOR read).
{
  const r = await rest(`orders?id=eq.${encodeURIComponent(orderB)}&select=id`, jwtA);
  check('customer A cannot read B order', noRows(r), `status=${r.status}`);
  const lines = await rest(`order_lines?order_id=eq.${encodeURIComponent(orderB)}&select=id`, jwtA);
  check('customer A cannot read B order lines', noRows(lines), `status=${lines.status}`);
  const own = await rest('orders?select=id&limit=1', jwtB);
  check('customer B can read own orders', own.status === 200, `status=${own.status}`);
}

// 3. Customer cannot change prices or order status directly (no UPDATE path).
{
  const price = await rest('items?id=not.is.null', jwtA, 'PATCH', { price: 1 });
  check('customer cannot change item price', blocked(price), `status=${price.status}`);
  const status = await rest(`orders?id=eq.${encodeURIComponent(orderB)}`, jwtA, 'PATCH', { status: 'delivered' });
  check('customer A cannot change B order status', blocked(status), `status=${status.status}`);
  const del = await rest(`orders?id=eq.${encodeURIComponent(orderB)}`, jwtA, 'DELETE');
  check('customer A cannot DELETE B order', blocked(del), `status=${del.status}`);
  // Even the owner has no direct PATCH path — mutations are RPC-only (H-14).
  const ownPatch = await rest(`orders?id=eq.${encodeURIComponent(orderB)}`, jwtB, 'PATCH', { status: 'delivered', final_total: 0 });
  check('owner cannot PATCH own order directly (RPC-only)', blocked(ownPatch), `status=${ownPatch.status}`);
}

// 4. INSERT-tamper (C-03): direct order/order_lines inserts must be rejected
//    even for the caller's own rows — Rs 0 orders, self-delivered, forged totals.
{
  const tamperBodies = [
    ['Rs 0 order', { regular_total: 0, saving_amount: 0, small_order_fee: 0, estimated_total: 0, status: 'new' }],
    ['self-delivered order', { regular_total: 100, saving_amount: 0, small_order_fee: 0, estimated_total: 100, status: 'delivered' }],
    ['forged totals order', { regular_total: 100000, saving_amount: 99999, small_order_fee: 0, estimated_total: 1, status: 'new' }],
  ];
  let n = 0;
  for (const [label, money] of tamperBodies) {
    n += 1;
    const r = await rest('orders', jwtA, 'POST', {
      code: `CLTAMP${n}X`, idempotency_key: `leak-tamper-${Date.now()}-${n}`,
      pickup_date: '2030-01-01', pickup_slot: '10 AM – 12 PM', address: 'leak test', ...money,
    });
    check(`customer direct INSERT rejected (${label})`, blocked(r), `status=${r.status}`);
  }
  const lineTamper = await rest('order_lines', jwtA, 'POST', {
    order_id: orderB, service_slug: 'wash-and-iron', item_name: 'Shirt', unit: 'per piece',
    qty: 1, base_price: 30, applied_price: 0, line_total: 0,
  });
  check('customer direct INSERT order_lines rejected', blocked(lineTamper), `status=${lineTamper.status}`);
}

// 5. Soft-deleted orders invisible (M-14). Needs a deleted B order id.
{
  if (!orderBDeleted) {
    skip('soft-deleted order invisible to owner', 'LEAK_ORDER_B_DELETED_ID not set — soft-delete a test order and re-run');
  } else {
    const asOwner = await rest(`orders?id=eq.${encodeURIComponent(orderBDeleted)}&select=id`, jwtB);
    check('soft-deleted order invisible to owner', noRows(asOwner), `status=${asOwner.status}`);
    const asOther = await rest(`orders?id=eq.${encodeURIComponent(orderBDeleted)}&select=id`, jwtA);
    check('soft-deleted order invisible to other customer', noRows(asOther), `status=${asOther.status}`);
  }
}

// 6. Profile phone immutability (M-14): owner PATCH of own phone must fail
//    or affect 0 rows. (Needs B's profile id = JWT sub; try via phone column
//    filter is not possible without knowing it — use a no-op-safe probe:
//    PATCH profiles with a new phone for rows visible to B.)
{
  const before = await rest('profiles?select=id,phone', jwtB);
  if (before.status === 200 && Array.isArray(before.json) && before.json.length === 1) {
    const pid = before.json[0].id;
    const patch = await rest(`profiles?id=eq.${encodeURIComponent(pid)}`, jwtB, 'PATCH', { phone: '9000000001' });
    const after = await rest(`profiles?id=eq.${encodeURIComponent(pid)}&select=phone`, jwtB);
    const unchanged = after.status === 200 && Array.isArray(after.json) && after.json[0]?.phone === before.json[0].phone;
    check('profile phone immutable', blocked(patch) || unchanged, `patch=${patch.status} unchanged=${unchanged}`);
  } else {
    skip('profile phone immutable', `could not read exactly one own profile (status=${before.status})`);
  }
}

// 7. create_order RPC: unknown item rejected; happy path recomputes and is
//    idempotent (needs LEAK_ITEM_ID). Uses a far-future-safe slot date:
//    tomorrow IST is computed client-side here; server re-validates.
{
  const unknown = await rpc('create_order', jwtA, {
    p_payload: {
      lines: [{ item_id: '00000000-0000-0000-0000-000000000000', qty: 1 }],
      slot: { date: '2030-01-01', window: '10 AM – 12 PM' },
      address: { line: 'leak test address', pin: '302021' },
      promo_code: null, idempotency_key: `leak-unknown-${Date.now()}`,
    },
  });
  check('RPC rejects unknown item', unknown.status >= 400, `status=${unknown.status}`);

  if (!itemId) {
    skip('RPC happy-path recompute + idempotency', 'LEAK_ITEM_ID not set — pass a real items.id and re-run');
  } else {
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
    const key = `leak-happy-${Date.now()}`;
    const payload = {
      lines: [{ item_id: itemId, qty: 1, price: 1, applied_price: 1, line_total: 1 }], // tampered prices must be ignored
      slot: { date: tomorrow, window: '10 AM – 12 PM' },
      address: { line: 'leak test address', pin: '302021' },
      promo_code: null, idempotency_key: key,
    };
    const first = await rpc('create_order', jwtA, { p_payload: payload });
    const created = first.status === 200 && first.json && typeof first.json.estimated_total === 'number';
    check('RPC creates order with server totals', created, `status=${first.status} total=${first.json?.estimated_total}`);
    check('RPC forces status new', first.json?.status === 'new', `status=${first.json?.status}`);
    check('RPC ignores tampered client price (total > 1)', (first.json?.regular_total ?? 0) > 1, `regular=${first.json?.regular_total}`);
    const replay = await rpc('create_order', jwtA, { p_payload: payload });
    check('RPC idempotent replay returns same order', replay.json?.id === first.json?.id && replay.json?.idempotent_replay === true, `replay=${replay.json?.idempotent_replay}`);
  }
}

console.log(ok ? `LEAK TEST: ALL PASS (${skips} skipped — skipped checks are NOT proven)` : 'LEAK TEST: FAIL — do not launch');
process.exit(ok ? 0 : 1);
