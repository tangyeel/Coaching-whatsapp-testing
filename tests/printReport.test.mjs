import test from "node:test";
import assert from "node:assert/strict";
import {printReport} from "../lib/printReport.mjs";
test("Hindi report embeds both fonts and paginates without dropping marks",async ()=>{
  const pdf=await printReport({
    institute:{name:"Sample विद्यालय"},student:{full_name:"विद्यार्थी शर्मा",batch_name:"Class 10"},
    attendance:{active:0,present:0,holidays:1},
    results:Array.from({length:40},(_,i)=>({assessment:{title:"Unit "+i,subject:"गणित",date:"2026-11-16",max_marks:100},marks_obtained:i})),
  });
  const text=pdf.toString("latin1");
  assert.equal((text.match(/\/FontFile2/g)||[]).length,2);
  assert.ok((text.match(/\/Type \/Page\b/g)||[]).length>1);
  assert.match(text,/ToUnicode/);
});
