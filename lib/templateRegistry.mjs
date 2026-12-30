const rollCall = ["student_name","batch_name","attendance_date","school_name"];
export const fields = Object.freeze({
  attendance_absent:rollCall,
  attendance_present:rollCall,
  attendance_summary:["student_name","period_label","present_count","absent_count","attendance_percentage","school_name"],
  marks_update:["student_name","test_name","max_marks","marks_obtained","test_date","school_name"],
  fee_reminder:["guardian_name","student_name","invoice_no","amount_due","due_date","school_name"],
  fee_paid:["student_name","amount","payment_mode","payment_date","receipt_no","school_name"],
});
const defaults = {
  student_name:"Student",batch_name:"Class",attendance_date:"Today",period_label:"This Month",
  present_count:"0",absent_count:"0",attendance_percentage:"No attendance recorded",test_name:"Test",
  max_marks:"100",marks_obtained:"0",test_date:"Today",guardian_name:"Parent/Guardian",
  invoice_no:"-",amount_due:"0",due_date:"Immediate",school_name:"School",amount:"0",
  payment_mode:"Cash",payment_date:"Today",receipt_no:"-",
};
const lengths = {guardian_name:100,student_name:100,invoice_no:60,amount_due:40,due_date:40};
export function utilityParams(key,data,schoolName,clean) {
  const values = {...data,school_name:schoolName,attendance_date:data.attendance_date || data.date};
  return fields[key].map(field=>({
    type:"text",text:clean(values[field],key==="fee_reminder" ? lengths[field] || 250 : 250,defaults[field]),
  }));
}
