import test from "node:test";
import assert from "node:assert/strict";
import {dispatchKey,uncertainDelivery} from "../lib/dispatchIdentity.mjs";
test("invoice identity survives job restart and separates stages and siblings",()=>{
  const event = {instituteId:"a",jobId:"b",source:{kind:"notice_sent_at"},item:{ref:"1",student_id:"x"},phone:"123"};
  const key = dispatchKey(event);
  assert.equal(key,dispatchKey({...event,jobId:"c"}));
  assert.notEqual(key,dispatchKey({...event,item:{...event.item,ref:"2"}}));
  assert.notEqual(key,dispatchKey({...event,item:{...event.item,student_id:"y"}}));
  assert.notEqual(key,dispatchKey({...event,source:{kind:"overdue_nudge_sent_at"}}));
});
test("ambiguous outcomes do not authorize refunds or retries",()=>{
  for (const status of [undefined,408,500,502]) assert.ok(uncertainDelivery({status}));
  assert.equal(uncertainDelivery({status:429}),false);
});
