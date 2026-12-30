import test from "node:test";
import assert from "node:assert/strict";
import {billingSchedule} from "../lib/billingSchedule.mjs";
import {deliveryEnabled} from "../lib/features.mjs";
const input={total:"36000",period:"monthly",count:12,start:"2028-01-31"};
test("monthly instalments retain the original day after a leap month",()=>{
  const rows=billingSchedule(input,{});
  assert.equal(rows.length,12);
  assert.ok(rows.every(row=>row.total===300000));
  assert.equal(rows[1].date,"2028-02-29");
  assert.equal(rows[2].date,"2028-03-31");
});
test("concession before GST and exact paise remainder",()=>{
  const rows=billingSchedule({...input,total:100,count:3,discount:20,discount_type:"percent"},{gstin:"SAMPLE",gst_rate_percent:18});
  assert.deepEqual(rows.map(r=>r.subtotal),[2666,2666,2668]);
  assert.equal(rows[0].gst,480);
  assert.equal(billingSchedule({...input,period:"yearly",start:"2028-02-29",discount:100},{})[1].date,"2029-02-28");
});
test("invalid dates, totals and overlapping custom dates rejected",()=>{
  for(const patch of [{start:"2026-02-30"},{total:"4abc"},{period:"one_time"},{discount:36000},{count:0},
    {period:"custom",count:2,dates:[input.start,input.start]}]) assert.throws(()=>billingSchedule({...input,...patch},{}));
});
test("messaging needs explicit opt-in and respects the kill switch",()=>{
  assert.equal(deliveryEnabled({DISPATCH_QUEUE:"true"}),false);
  assert.equal(deliveryEnabled({WHATSAPP_DELIVERY_ENABLED:"true"}),true);
  assert.equal(deliveryEnabled({WHATSAPP_DELIVERY_ENABLED:"true",DISPATCH_PAUSED:"true"}),false);
});

import {parentMenu} from "../lib/parentMenu.mjs";
test("shared phone menus reveal only trusted portal links",()=>{
  assert.match(parentMenu("Hi"),/Attendance/);
  assert.match(parentMenu("२","https://sample.invalid"),/student\?tab=report-card/);
  assert.match(parentMenu("FEES","https://sample.invalid"),/student\?tab=fees/);
  assert.doesNotMatch(parentMenu("report","http://sample.invalid"),/sample.invalid/);
  assert.match(parentMenu("STOP"),/stopped/);
});
