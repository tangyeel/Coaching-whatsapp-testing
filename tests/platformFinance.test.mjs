import test from "node:test";
import assert from "node:assert/strict";
import {platformSummary} from "../lib/platformFinance.mjs";

const annual={currency:"INR",status:"paid",amount_paise:1200000,billing_period_start:"2026-01-01",
  billing_period_end:"2027-01-01",collected_at:"2025-12-31T19:00:00Z"};
test("day-weighted platform revenue reconciles over all 12 service months",()=>{
  const reports=Array.from({length:12},(_,i)=>platformSummary([annual,{...annual,status:"pending"}],
    [{paid_on:"2026-01-30",amount_paise:30000}],"2026-"+String(i+1).padStart(2,"0")));
  assert.equal(reports.reduce((sum,r)=>sum+r.earned,0),1200000);
  assert.equal(reports[0].cash,1170000);
  assert.equal(reports[1].cash,0);
  assert.equal(reports[0].profit,Math.round(1200000*31/365)-30000);
});
test("incomplete historical entries stay outside earned totals",()=>{
  const report=platformSummary([{...annual,collected_at:null,created_at:annual.collected_at,billing_period_end:null}],[],"2026-01");
  assert.equal(report.estimated,1200000);
  assert.equal(report.unallocated,1200000);
  assert.equal(report.margin,null);
});
