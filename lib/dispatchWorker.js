import {deliveryEnabled} from "@/lib/features.mjs";
import { resolveAttendanceRecipients, resolveMarksRecipients } from "@/lib/whatsappSend";
import { buildFeeRecipients, isOverdueForNudge, needsFeeNotice } from "@/lib/whatsappAlerts.mjs";
import { dispatchTemplateBatch } from "@/lib/whatsappDispatch";
import { formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { formatCurrency, formatDate } from "@/lib/utils";
import { routeDenied } from "@/lib/accessPolicy.mjs";

export async function currentRecipient(admin, institute, row) {
  const {source_kind:kind, source_id:id, student_id:studentId} = row;
  if (!id || !studentId) return null;
  if (kind === "absence" || kind === "marks") {
    const current = kind === "absence"
      ? await resolveAttendanceRecipients({admin,institute,sessionId:id,resend:true})
      : await resolveMarksRecipients({admin,institute,assessmentId:id,resend:true});
    if (current.code === "LOOKUP_FAILED") throw new Error("Source lookup failed");
    return current.recipients?.find(item => item.student_id === studentId);
  }
  if (!["manual_reminder","receipt","notice_sent_at","overdue_nudge_sent_at"].includes(kind)) return null;
  const {data, error} = await admin.from(kind === "receipt" ? "fee_payments" : "fee_invoices")
    .select("*,student:students(full_name,institute_id,guardian_name,guardian_phone,is_active,deleted_at)")
    .eq("id",id).eq("student_id",studentId).eq("institute_id",institute.id).maybeSingle();
  if (error) throw new Error("Ledger lookup failed");
  const student = data?.student;
  if (!student?.is_active || student.deleted_at || student.institute_id !== institute.id) return null;
  if (kind === "receipt") return {
    ref:id,student_id:studentId,student_name:student.full_name,guardian_name:student.guardian_name || "Parent",
    guardian_phone:student.guardian_phone,amount:formatCurrency(data.amount),
    payment_mode:formatPaymentModeLabel(data.payment_mode),payment_date:formatDate(data.payment_date),
    receipt_no:data.receipt_no,
  };
  if (kind === "manual_reminder") return ["unpaid","partial"].includes(data.status) ? buildFeeRecipients({invoices:[data]})[0] : null;
  // A previous provider acceptance can be followed by a failed delivery webhook.
  if (row.status === "failed" || row.original_id) data[kind] = null;
  if (kind === "notice_sent_at" ? !needsFeeNotice(data) : !isOverdueForNudge(data,new Date())) return null;
  return buildFeeRecipients({invoices:[data]})[0];
}

export async function sendCurrent(admin,institute,job,row,actor=null) {
  if (!institute.is_active || routeDenied({role:"institute_admin",institutes:institute},"POST","/api/messages/send"))
    return {ok:false,code:"PAUSED"};
  if (!row.original_id && row.status==="leased" && ["notice_sent_at","overdue_nudge_sent_at"].includes(row.source_kind) && !institute.fee_reminder_autopilot) {
    return {ok:false,code:"STALE"};
  }
  const item = await currentRecipient(admin,institute,row);
  if (!item?.guardian_phone) return {ok:false,code:"STALE"};
  const lease = row.status === "leased" ? row : null;
  const kind = row.source_kind;
  const result = await dispatchTemplateBatch({
    admin,institute,templateKey:job.template_key,createdBy:actor,recipients:[item],
    source:{kind,id:row.source_id,originalId:lease ? null : row.id},lease,resumeJobId:lease ? job.id : null,
  });
  if (result.successCount && kind !== "receipt" && kind !== "manual_reminder") {
    const now = new Date().toISOString();
    const {error} = kind === "absence"
      ? await admin.from("attendance_records").update({alert_sent_at:now}).eq("session_id",row.source_id).eq("student_id",row.student_id)
      : kind === "marks"
        ? await admin.from("assessment_results").update({marks_sent_at:now}).eq("assessment_id",row.source_id).eq("student_id",row.student_id)
        : await admin.from("fee_invoices").update({[kind]:now}).eq("institute_id",institute.id).eq("id",row.source_id);
    if (error) console.error("Message accepted but stamp failed",row.id);
  }
  return result;
}

export async function scanFees(admin) {
  let queued=0;
  for (let n=0;n<5;n++) {
    const {data,error}=await admin.rpc("enqueue_fee_page");
    if (error) throw error;
    if (data===-1) return {queued,complete:true};
    queued+=data;
  }
  return {queued,complete:false};
}

export async function runDispatch(admin) {
  if (process.env.DISPATCH_QUEUE !== "true" || !deliveryEnabled()) return 0;
  await scanFees(admin);
  const worker = crypto.randomUUID();
  const deadline = Date.now()+35000;
  let processed = 0;
  while (processed < 20 && Date.now()<deadline && process.env.DISPATCH_PAUSED !== "true") {
    const {data,error} = await admin.rpc("claim_dispatch",{worker});
    if (error) throw error;
    const row = data?.[0];
    if (!row) break;
    const {data:job,error:lookup} = await admin.from("message_jobs")
      .select("id,template_key,institute:institutes(*)").eq("id",row.job_id).single();
    if (lookup || !job?.institute) throw new Error("Cannot resolve dispatch");
    let result;
    try {
      result = await sendCurrent(admin,job.institute,job,row);
    } catch {
      // The status guard below only releases work before a provider attempt.
      result = {ok:false,code:"SOURCE_UNAVAILABLE"};
    }
    // Only a pre-provider lease may return to the queue.
    const skipped = result.code === "STALE" || result.skippedOptOutCount;
    if (result.code==="NO_CREDENTIALS") {
      const {error:pauseError}=await admin.from("institutes").update({dispatch_paused:true}).eq("id",job.institute.id);
      if (pauseError) throw pauseError;
    }
    const {error:finishError} = await admin.from("message_recipients").update({
      status: skipped ? "skipped" : row.attempts >= 4 ? "failed" : "pending",
      attempts:row.attempts+1,available_at:new Date(Date.now()+60000*2**row.attempts).toISOString(),
      error_message:result.code || "No provider attempt",
    }).eq("id",row.id).eq("lease_owner",worker).eq("status","leased");
    if (finishError) throw finishError;
    const {error:countError} = await admin.rpc("refresh_dispatch",{target:job.id});
    if (countError) throw countError;
    processed++;
  }
  return processed;
}
