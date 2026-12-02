import test from "node:test";
import assert from "node:assert/strict";

import {
  attachBatchMemberships,
  removeStudentFromBatches,
  setStudentBatches,
  studentBatchIds,
} from "../lib/studentBatches.mjs";

/**
 * Minimal stand in for the Supabase client. Every builder is awaitable, reads
 * come from `tables`, and writes are recorded so a test can assert the exact
 * query that a route would have run.
 */
function fakeAdmin({ tables = {} } = {}) {
  const writes = [];
  const queries = [];

  function from(table) {
    const state = {
      table,
      rows: tables[table] || [],
      op: "select",
      filters: {},
      payload: null,
    };
    queries.push(state);

    const builder = {
      select() {
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      eq(column, value) {
        state.filters[column] = value;
        return builder;
      },
      is(column, value) {
        state.filters[column] = value;
        return builder;
      },
      in(column, values) {
        state.filters[column] = values;
        return builder;
      },
      insert(rows) {
        state.op = "insert";
        state.payload = rows;
        writes.push(state);
        return builder;
      },
      upsert(rows) {
        state.op = "upsert";
        state.payload = rows;
        writes.push(state);
        return builder;
      },
      update(rows) {
        state.op = "update";
        state.payload = rows;
        writes.push(state);
        return builder;
      },
      delete() {
        state.op = "delete";
        writes.push(state);
        return builder;
      },
      then(resolve) {
        resolve({ data: state.op === "select" ? state.rows : null, error: null });
      },
    };

    return builder;
  }

  return { from, writes, queries };
}

test("setStudentBatches adds the new batch and drops the old one", async () => {
  const admin = fakeAdmin({
    tables: {
      batches: [{ id: "b1" }],
      student_batches: [{ batch_id: "b2" }],
    },
  });

  const error = await setStudentBatches(admin, {
    instituteId: "inst-1",
    studentId: "s1",
    batchIds: ["b1"],
  });

  assert.equal(error, null);

  const upsert = admin.writes.find((write) => write.op === "upsert");
  assert.deepEqual(upsert.payload, [
    { institute_id: "inst-1", student_id: "s1", batch_id: "b1" },
  ]);

  const removed = admin.writes.find((write) => write.op === "delete");
  assert.deepEqual(removed.filters.batch_id, ["b2"]);
  assert.equal(removed.filters.institute_id, "inst-1");
  assert.equal(removed.filters.student_id, "s1");
});

test("a batch that is not live can never be joined", async () => {
  const admin = fakeAdmin({
    tables: {
      batches: [{ id: "b1" }],
      student_batches: [{ batch_id: "b1" }],
    },
  });

  const error = await setStudentBatches(admin, {
    instituteId: "inst-1",
    studentId: "s1",
    batchIds: ["b1", "archived-batch"],
  });

  assert.equal(error, null);
  assert.equal(admin.writes.length, 0, "nothing to add and nothing to remove");
});

test("studentBatchIds is always scoped to one institute", async () => {
  const admin = fakeAdmin({ tables: { student_batches: [{ batch_id: "b1" }] } });

  const ids = await studentBatchIds(admin, "inst-7", "s1");

  assert.deepEqual(ids, ["b1"]);
  assert.equal(admin.queries[0].filters.institute_id, "inst-7");
  assert.equal(admin.queries[0].filters.student_id, "s1");
});

test("attachBatchMemberships hides archived batches", async () => {
  const admin = fakeAdmin({
    tables: {
      student_batches: [
        {
          student_id: "s1",
          batch_id: "b1",
          batches: { id: "b1", name: "Science", is_active: true, deleted_at: null },
        },
        {
          student_id: "s1",
          batch_id: "b2",
          batches: { id: "b2", name: "Old Maths", is_active: false, deleted_at: "2026-04-01" },
        },
      ],
    },
  });

  const [student] = await attachBatchMemberships(admin, [{ id: "s1" }], "inst-1");

  assert.deepEqual(student.batch_ids, ["b1"]);
  assert.deepEqual(student.batch_names, ["Science"]);
  assert.equal(admin.queries[0].filters.institute_id, "inst-1");
});

test("attachBatchMemberships falls back to the primary batch for legacy rows", async () => {
  const admin = fakeAdmin({ tables: { student_batches: [] } });

  const [student] = await attachBatchMemberships(
    admin,
    [{ id: "s1", batches: { id: "b9", name: "Legacy" } }],
    "inst-1"
  );

  assert.deepEqual(student.batch_ids, ["b9"]);
  assert.deepEqual(student.batch_names, ["Legacy"]);
});

test("removeStudentFromBatches deletes one membership only", async () => {
  const admin = fakeAdmin();

  const error = await removeStudentFromBatches(admin, {
    instituteId: "inst-1",
    studentId: "s1",
    batchIds: ["b1"],
  });

  assert.equal(error, null);
  assert.equal(admin.writes.length, 1);
  const [write] = admin.writes;
  assert.equal(write.op, "delete");
  assert.equal(write.filters.institute_id, "inst-1");
  assert.equal(write.filters.student_id, "s1");
  assert.deepEqual(write.filters.batch_id, ["b1"]);
});

test("removeStudentFromBatches does nothing without a batch", async () => {
  const admin = fakeAdmin();

  const error = await removeStudentFromBatches(admin, {
    instituteId: "inst-1",
    studentId: "s1",
    batchIds: [],
  });

  assert.equal(error, null);
  assert.equal(admin.writes.length, 0);
});
