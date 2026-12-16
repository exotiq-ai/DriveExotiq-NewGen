// Run from website with a disposable dependency. PGlite creates a fresh in-memory
// PostgreSQL instance. No connection string, account, or mail service is used.
// scratch=$(mktemp -d)
// npm install --prefix "$scratch" --no-save --no-package-lock --ignore-scripts @electric-sql/pglite@0.5.8
// NODE_PATH="$scratch/node_modules" node scripts/verify-miami-database.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { PGlite } = createRequire(import.meta.url)("@electric-sql/pglite");
const db = new PGlite();
const query = async (sql, ...args) => (await db.query(sql, args)).rows;
const migration = new URL("../docs/miami/001-intake.sql", import.meta.url);

try {
  // Exercise revocations even when the host grants access to new tables by default.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  await db.exec(await readFile(migration, "utf8"));
  const tables = ["de_miami_requests", "de_miami_mail", "de_miami_history"];
  for (const table of tables) {
    const [row] = await query("select relrowsecurity from pg_class where oid = $1::regclass", table);
    assert.equal(row.relrowsecurity, true, table);
  }
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    for (const table of [...tables, "de_miami_queue"]) {
      const [row] = await query(
        "select has_table_privilege($1, 'select,insert,update,delete,truncate,references,trigger') as allowed",
        table,
      );
      assert.equal(row.allowed, false, `${role} access to ${table}`);
      await assert.rejects(query(`select * from ${table}`), { code: "42501" });
    }
    for (const fn of ["de_miami_record()", "de_miami_count_claim()"]) {
      const [row] = await query("select has_function_privilege($1, 'execute') as allowed", fn);
      assert.equal(row.allowed, false, `${role} access to ${fn}`);
    }
  }

  await db.exec("set role service_role");
  for (const table of tables) {
    await assert.rejects(query(`delete from ${table} where false`), { code: "42501" });
  }
  await assert.rejects(query("update de_miami_history set status = 'closed' where false"), { code: "42501" });
  const inquiry = randomUUID();
  const garage = randomUUID();
  const trip = {
    email: "guest@example.test", start: "2027-01-15", end: "2027-01-17",
    carId: "ferrari-488-spider", source: "vehicle",
  };
  const submit = (id, owner = "A", email = trip.email, age = "0 hours") => query(
    `insert into de_miami_requests(id, kind, assigned_owner, payload, supplier_key, listing_slug, created_at)
     values ($1, 'inquiry', $2, $3, 'miami', $4, now() - $5::interval)`,
    id, owner, { ...trip, email }, trip.carId, age,
  );
  const save = (id, key) => query(
    "insert into de_miami_requests(id, kind, payload, garage_key) values ($1, 'garage', $2, $3)",
    id, { email: trip.email, carIds: [trip.carId] }, key,
  );
  await assert.rejects(submit(inquiry, null), { code: "23514" });
  await assert.rejects(save(garage, null), { code: "23514" });
  await submit(inquiry);
  await save(garage, "private-token");
  await assert.rejects(submit(inquiry), { code: "23505" });
  await assert.rejects(save(randomUUID(), "private-token"), { code: "23505" });
  assert.deepEqual(
    await query("select request_id, target, state from de_miami_mail order by request_id = $1, target", inquiry),
    [
      { request_id: garage, target: "guest", state: "queued" },
      { request_id: inquiry, target: "guest", state: "queued" },
      { request_id: inquiry, target: "staff", state: "queued" },
    ],
  );
  const queue = () => query(`select kind, unanswered, guest_notice, staff_notice from de_miami_queue order by kind`);
  const [saved, pending] = await queue();
  assert.deepEqual(saved, { kind: "garage", unanswered: false, guest_notice: "queued", staff_notice: null });
  assert.deepEqual(pending, { kind: "inquiry", unanswered: true, guest_notice: "queued", staff_notice: "queued" });
  const [listing] = await query("select * from de_miami_queue where id = $1", inquiry);
  assert.equal(listing.supplier_key, "miami");
  assert.equal(listing.listing_slug, trip.carId);
  assert.equal(listing.pickup_date, trip.start);
  assert.equal(listing.return_date, trip.end);
  assert.ok(!("payload" in listing || "garage_key" in listing));

  const claim = (age = "0 minutes") => query(`update de_miami_mail set state = 'sending', claimed_at = now() - $2::interval
    where request_id = $1 and (state in ('queued','failed')
      or (state = 'sending' and claimed_at < now() - interval '5 minutes')) returning target`, inquiry, age);
  assert.equal((await claim()).length, 2);
  assert.deepEqual(await claim(), []);
  await query(`update de_miami_mail set state = case target when 'guest' then 'sent' else 'failed' end
               where request_id = $1`, inquiry);
  assert.deepEqual((await queue())[1], { ...pending, guest_notice: "sent", staff_notice: "failed" });
  // Simulate an abandoned retry without a separate update to claimed_at.
  assert.deepEqual(await claim("6 minutes"), [{ target: "staff" }]);
  assert.deepEqual(await claim(), [{ target: "staff" }]);
  await query("update de_miami_mail set state = 'sent' where request_id = $1", inquiry);
  assert.deepEqual(
    await query("select target, attempts from de_miami_mail where request_id = $1 order by target", inquiry),
    [{ target: "guest", attempts: 1 }, { target: "staff", attempts: 3 }],
  );
  await query("update de_miami_requests set assigned_owner = 'B', status = 'checking' where id = $1", inquiry);
  assert.equal((await queue())[1].unanswered, true);
  await query("update de_miami_requests set first_response_at = now() where id = $1", inquiry);
  assert.equal((await queue())[1].unanswered, false);
  assert.deepEqual(await query(`select request_id, assigned_owner, status, first_response_at is not null as replied
    from de_miami_history order by assigned_owner, replied`), [
    { request_id: inquiry, assigned_owner: "A", status: "new", replied: false },
    { request_id: inquiry, assigned_owner: "B", status: "checking", replied: false },
    { request_id: inquiry, assigned_owner: "B", status: "checking", replied: true },
  ]);

  // Garage and inquiries share a rolling limit. A rejected insert must leave no partial work.
  await submit(randomUUID(), "A", trip.email, "61 minutes");
  for (let i = 0; i < 3; i++) await submit(randomUUID());
  const sixth = randomUUID();
  await assert.rejects(submit(sixth), { code: "P0429" });
  for (const table of tables) {
    const key = table === "de_miami_requests" ? "id" : "request_id";
    assert.deepEqual(await query(`select 1 from ${table} where ${key} = $1`, sixth), []);
  }
  await submit(sixth, "B", "another@example.test");
  for (const status of ["unfilled", "closed"]) {
    await query("update de_miami_requests set status = $1 where id = $2", status, sixth);
    const [item] = await query("select unanswered from de_miami_queue where id = $1", sixth);
    assert.equal(item.unanswered, false, status);
  }
  console.log("Miami intake migration passed: access, queue, notices, ownership, history, retries and rate limit.");
} finally {
  await db.close();
}
