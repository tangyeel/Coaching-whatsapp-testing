import test from "node:test";
import assert from "node:assert/strict";
import {fields,utilityParams} from "../lib/templateRegistry.mjs";
import {buildFeeReceiptParams} from "../lib/feeReceipt.mjs";
import {UTILITY_TEMPLATE_KEYS} from "../lib/quota.mjs";
const fixture = {student_name:"A",batch_name:"B",attendance_date:"D",period_label:"P",present_count:3,
  absent_count:1,attendance_percentage:"75%",test_name:"Exam",max_marks:25,marks_obtained:0,test_date:"T",
  guardian_name:"G",invoice_no:"I",amount_due:"20",due_date:"F",amount:"10",payment_mode:"upi",payment_date:"M",receipt_no:"R"};
const expected = {
  attendance_absent:"A B D S",attendance_present:"A B D S",attendance_summary:"A P 3 1 75% S",
  marks_update:"A Exam 25 0 T S",fee_reminder:"G A I 20 F S",fee_paid:"A 10 UPI M R S",
};
test("all utility templates preserve provider position and zero marks",()=>{
  assert.deepEqual(UTILITY_TEMPLATE_KEYS,Object.keys(expected));
  for (const key of Object.keys(fields)) {
    const params = key==="fee_paid" ? buildFeeReceiptParams(fixture,"S") : utilityParams(key,fixture,"S",String);
    assert.equal(params.map(p=>p.text).join(" "),expected[key]);
  }
});
