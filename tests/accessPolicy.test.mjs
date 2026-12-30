import { test } from "node:test";
import assert from "node:assert/strict";
import { routeDenied } from "../lib/accessPolicy.mjs";

test("access matrix restricts family, staff, operator and expired accounts", () => {
  const blocked = (role, path, method="GET", institutes={}) =>
    routeDenied({ role, institutes }, method, "/api/"+path);
  for (const path of ["students","analytics/attendance","messages/history","admin/audit","fees/invoices"])
    assert.ok(blocked("student",path));
  assert.ok(!blocked("student","student/profile"));
  assert.ok(blocked("teacher","fees/packages"));
  assert.ok(blocked("teacher","students","POST"));
  assert.ok(!blocked("teacher","assessments/a/results","POST"));
  assert.ok(blocked("institute_admin","admin/institutes","POST"));
  assert.ok(!blocked("institute_admin","admin/institutes","PATCH"));
  for (const org of [{billing_status:"paused"},{trial_ends_at:"2000-01-01"},{auto_renew:false,current_period_end:"2000-01-01"}]) {
    assert.ok(blocked("teacher","students","GET",org));
    assert.ok(blocked("institute_admin","fees/payments","POST",org));
    assert.ok(!blocked("institute_admin","fees/export","GET",org));
    assert.ok(!blocked("institute_admin","quota/request","POST",org));
  }
  assert.ok(!blocked("global_admin","admin/institutes","PATCH"));
});

test("optional staff are default denied outside their exact method and route",()=>{
  for(const role of ["accountant","receptionist"]){
    const deny=(path,method="GET",institutes={})=>routeDenied({role,institutes},method,"/api/"+path);
    assert.equal(deny("staff/workspace"),false);
    assert.equal(deny("staff/workspace","GET",{billing_status:"paused"}),true);
    assert.equal(deny("fees/payments","POST"),role!=="accountant");
    assert.equal(deny("fees/export"),role!=="accountant");
    assert.equal(deny("admissions/id/convert","POST"),role!=="receptionist");
    assert.equal(deny("admissions","PATCH"),role!=="receptionist");
    for(const path of ["staff","admin/audit","students","analytics/attendance","messages/history","student/profile","fees/invoices","unknown"])
      for(const method of ["GET","POST","DELETE"]) assert.ok(deny(path,method));
    assert.ok(deny("fees/payments","DELETE"));
  }
});
