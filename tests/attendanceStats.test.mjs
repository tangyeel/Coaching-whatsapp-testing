import test from "node:test";
import assert from "node:assert/strict";
import {learningSummary,attendancePercent,reportPeriod,eligibleHolidays} from "../lib/attendanceStats.mjs";
test("absence differs from missing data",()=>{
  assert.equal(attendancePercent(0,0),null);
  assert.equal(attendancePercent(0,1),0);
  assert.equal(attendancePercent(2,3),67);
});
test("periods reject rolled dates and inverted ranges",()=>{
  assert.equal(reportPeriod(new URLSearchParams("from=2025-02-29")),null);
  assert.equal(reportPeriod(new URLSearchParams("from=2024-02-29&to=2024-01-01")),null);
  assert.equal(reportPeriod(new URLSearchParams("from=2024-02-29")).from,"2024-02-29");
});
test("holiday eligibility includes entry and excludes departure",()=>{
  const history=[{batch_id:"a",starts_on:"2025-01-02",ends_on:"2025-01-03"}];
  const sessions=[1,2,3].map(n=>({date:"2025-01-0"+n,batch_id:"a"}));
  assert.deepEqual(eligibleHolidays(sessions,history),[sessions[1]]);
});

test("batch summaries separate a shared student and retain zero marks",()=>{
  const record={student_id:"one",marks_obtained:0,status:"present"};
  const rows=learningSummary([{batch_id:"a",records:[record]}],[
    {batch_id:"b",max_marks:10,results:[record]},
    {batch_id:"a",max_marks:50,results:[{...record,marks_obtained:40}]},
  ]);
  assert.deepEqual(rows.map(row=>[row.attendance,row.score]),[[100,80],[null,0]]);
});

import {subjectStats} from "../lib/marksStats.mjs";
test("subject stats include zero and weight unequal maxima per learner",()=>{
  const exam=(batch_id,date,max_marks,score)=>({batch_id,date,subject:"Maths",max_marks,
    results:[{student_id:"one",marks_obtained:score},{student_id:"two",marks_obtained:0},{student_id:"three",marks_obtained:null}]});
  const [a,b]=subjectStats([exam("a","2026-02-01",50,40),exam("a","2026-01-01",100,75),exam("b","2026-01-01",10,10)]);
  assert.equal(a.learners.length,2);
  assert.equal(a.learners[0].percentage,76.7);
  assert.equal(a.learners[0].results[0].maximum,100);
  assert.equal(a.median,38.4);
  assert.equal(b.highest,100);
});
