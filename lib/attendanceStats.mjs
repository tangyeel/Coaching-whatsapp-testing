export function reportPeriod(params) {
  const from = params.get("from") || null;
  const to = params.get("to") || null;
  for (const value of [from,to]) {
    if (!value) continue;
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0,10)!==value) return null;
  }
  return from && to && from>to ? null : {from,to};
}

export function inPeriod(query,column,{from,to}) {
  if (from) query = query.gte(column,from);
  if (to) query = query.lte(column,to);
  return query;
}

export function attendancePercent(present,total) {
  return total>0 ? Math.round(present*100/total) : null;
}

export function eligibleHolidays(sessions,history) {
  return sessions.filter(session=>history.some(m=>m.batch_id===session.batch_id &&
    m.starts_on<=session.date && (!m.ends_on || session.date<m.ends_on)));
}

export async function studentHolidays(admin,instituteId,studentId,period={},allowed=null) {
  const {data:history,error} = await admin.from("membership_history").select("batch_id,starts_on,ends_on")
    .eq("institute_id",instituteId).eq("student_id",studentId);
  if (error) throw error;
  const ids = [...new Set(history.map(m=>m.batch_id))].filter(id=>!allowed || allowed.includes(id));
  if (!ids.length) return [];
  const query = admin.from("attendance_sessions").select("id,batch_id,date,is_holiday,holiday_title")
    .eq("institute_id",instituteId).eq("is_holiday",true).in("batch_id",ids);
  const data = await allReportRows(inPeriod(query,"date",period));
  return eligibleHolidays(data,history);
}

export async function allReportRows(query) {
  const rows = [];
  for (;;) {
    const {data,error} = await query.order("id").range(rows.length,rows.length+499);
    if (error) throw error;
    rows.push(...data);
    if (data.length<500) return rows;
  }
}

export function learningSummary(sessions,tests) {
  const rows = new Map();
  function entry(batch,record) {
    const key = batch.batch_id+":"+record.student_id;
    if (!rows.has(key)) rows.set(key,{batchId:batch.batch_id,batch:batch.batches?.name,
      studentId:record.student_id,name:record.student?.full_name,roll:record.student?.roll_no,
      present:0,total:0,earned:0,possible:0,tests:0});
    return rows.get(key);
  }
  for (const session of sessions) {
    for (const record of session.records || []) {
      const row = entry(session,record);
      row.total++;
      if (record.status==="present") row.present++;
    }
  }
  for (const test of tests) {
    for (const result of test.results || []) {
      if (result.marks_obtained==null || !(Number(test.max_marks)>0)) continue;
      const row = entry(test,result);
      row.tests++;
      row.earned+=Number(result.marks_obtained);
      row.possible+=Number(test.max_marks);
    }
  }
  return [...rows.values()].map(row=>({...row,attendance:attendancePercent(row.present,row.total),
    score:attendancePercent(row.earned,row.possible)})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}
