import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { SCHEMA_STEPS, applySchemaSteps } from "./db.ts";

test("applySchemaSteps applies each step once, in order, and records it", async () => {
  const db = new PGlite();
  const steps = ["CREATE TABLE marks (n integer NOT NULL)", "INSERT INTO marks VALUES (1)"];
  await applySchemaSteps(db, steps);
  await applySchemaSteps(db, steps);
  await applySchemaSteps(db, [...steps, "INSERT INTO marks VALUES (3)"]);
  const marks = (await db.query<{ n: number }>("SELECT n FROM marks ORDER BY n")).rows.map((r) => r.n);
  const applied = (await db.query<{ id: number }>("SELECT id FROM schema_steps ORDER BY id")).rows.map((r) => r.id);
  assert.deepEqual(marks, [1, 3]);
  assert.deepEqual(applied, [1, 2, 3]);
  await db.close();
});

test("a failed step rolls back the whole run, so the next run starts from the last recorded step", async () => {
  const db = new PGlite();
  await applySchemaSteps(db, ["CREATE TABLE marks (n integer NOT NULL)"]);
  await assert.rejects(applySchemaSteps(db, ["CREATE TABLE marks (n integer NOT NULL)", "INSERT INTO marks VALUES (1)", "SELECT nope"]));
  const applied = (await db.query<{ id: number }>("SELECT id FROM schema_steps ORDER BY id")).rows.map((r) => r.id);
  assert.deepEqual(applied, [1]);
  assert.equal((await db.query("SELECT n FROM marks")).rows.length, 0);
  await db.close();
});

test("the real schema applies on an empty database, and a second run changes nothing", async () => {
  const db = new PGlite();
  await applySchemaSteps(db);
  await applySchemaSteps(db);
  const applied = (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM schema_steps")).rows[0].n;
  assert.equal(applied, SCHEMA_STEPS.length);
  await db.close();
});
