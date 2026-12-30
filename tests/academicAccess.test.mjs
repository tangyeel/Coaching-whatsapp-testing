import test from "node:test";
import assert from "node:assert/strict";
import { workspaceError, assertRoster } from "../lib/academicAccess.mjs";

test("suspension blocks existing tenant sessions and preserves active operator recovery", () => {
  const profile = { role:"teacher", is_active:true, institute_id:"a", institutes:{ id:"a", is_active:true } };
  assert.equal(workspaceError(profile), null);
  for (const institutes of [null, { id:"a", is_active:false }, { id:"b", is_active:true }])
    assert.ok(workspaceError({ ...profile, institutes }));
  assert.equal(workspaceError({ role:"global_admin", is_active:true }), null);
  assert.ok(workspaceError({ role:"global_admin", is_active:false }));
});

test("roster validation checks every chunk and fails closed before writes", async () => {
  const ids = Array.from({length:201}, (_,i) => String(i));
  const admin = {
    from(table) {
      assert.equal(table, "student_batches");
      const filters = {};
      return {
        select() { return this; },
        eq(key,value) { filters[key] = value; return this; },
        is(key,value) { return this.eq(key,value); },
        in(key,values) {
          assert.equal(key,"student_id");
          assert.ok(values.length <= 100);
          assert.deepEqual(filters, { institute_id:"a", batch_id:"b", "students.institute_id":"a",
            "students.is_active":true, "students.deleted_at":null });
          if (values.includes("offline")) return { error: new Error("offline") };
          return { data:values.filter(id => ids.includes(id)).map(student_id => ({student_id})) };
        },
      };
    },
  };
  const verify = rows => assertRoster(admin,"a","b",rows);
  assert.ok((await verify(ids)).ok);
  assert.equal((await verify([...ids,"outside"])).status,403);
  assert.equal((await verify(["offline"])).status,503);
  for (const invalid of [["1","1"],[null],[""]]) assert.equal((await verify(invalid)).status,400);
});
