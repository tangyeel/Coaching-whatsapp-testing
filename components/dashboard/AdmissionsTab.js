"use client";
import { useEffect, useState } from "react";

export default function AdmissionsTab({batches,students,onEnrolled,guardianAccess=true}) {
  const [status,setStatus] = useState("pending");
  const [page,setPage] = useState(0);
  const [revision,refresh] = useState(0);
  const [rows,setRows] = useState(null);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  useEffect(()=>{
    let current=true;
    setRows(null);
    fetch("/api/admissions?status="+status+"&page="+page).then(async response=>{
      const json = await response.json();
      if (!response.ok) throw new Error(json.error);
      if (current) setRows(json.data);
    }).catch(()=>{if(current){setRows([]);setNotice("Unable to load applications.");}});
    return ()=>{current=false;};
  },[status,page,revision]);

  async function submit(event,row) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const action = event.nativeEvent.submitter?.value;
    if (!action || busy) return;
    if (action!=="Save" && !window.confirm(action+" for "+(row?.student_name || fields.email)+"?")) return;
    const enrol = action==="Enrol";
    const path = !row ? "/api/students/guardian" : enrol ? "/api/admissions/"+row.id+"/convert" : "/api/admissions";
    setBusy(true);
    try {
      const response = await fetch(path,{method:row&&!enrol?"PATCH":"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...fields,id:row?.id,reject:action==="Reject",revoke:action==="Revoke access"})});
      const json = await response.json();
      if (!response.ok) throw new Error(json.error);
      setNotice(enrol?"Student enrolled.":!row?"Guardian access updated.":"Application updated.");
      if (enrol) onEnrolled();
      refresh(n=>n+1);
    } catch(error) { setNotice(error.message || "Could not save. Refresh and try again."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-5 text-light">
    <h2 className="text-xl font-bold">Admissions</h2>
    <p role="status">{notice}</p>
    <select aria-label="Application status" className="field" value={status} onChange={e=>{setPage(0);setStatus(e.target.value);}}>
      {["pending","approved","rejected"].map(s=><option key={s} value={s}>{s}</option>)}
    </select>
    {!rows ? <p>Loading applications…</p> : !rows.length ? <p>No applications on this page.</p> : rows.map(row=>
      <form key={row.id} className="panel p-4 space-y-3" onSubmit={e=>submit(e,row)}>
        <h3 className="font-bold">{row.student_name}</h3>
        <p>{row.parent_name} · {row.parent_phone} {row.parent_email}</p>
        {status==="pending" ? <>
          {row.matches?.length>0 && <label>Students with the same guardian phone
            <select className="field" name="existing" defaultValue="">
              <option value="">Enrol a new student</option>
              {row.matches.map(s=><option key={s.id} value={s.id}>Add {s.full_name} ({s.roll_no || "no roll number"}) to the selected batch</option>)}
            </select>
          </label>}
          <label>Placement<select className="field" name="batch_id" defaultValue={row.batch_id || ""}>
            <option value="">Choose batch</option>
            {batches.filter(b=>b.is_active && !b.deleted_at).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Enquiry stage<select name="stage" className="field" defaultValue={row.stage||"new"}>
              {["new","contacted","demo_booked","demo_attended","interested","fee_discussion"].map(key=>
                <option key={key} value={key}>{key.replaceAll("_"," ")}</option>)}
            </select></label>
            <label>Lead source<input name="lead_source" className="field" defaultValue={row.lead_source}/></label>
            <label>Last contacted<input name="last_contact" className="field" type="date" defaultValue={row.last_contact||""}/></label>
            <label>Demo time (IST)<input name="demo_at" className="field" type="datetime-local"
              defaultValue={row.demo_at?new Date(Date.parse(row.demo_at)+19800000).toISOString().slice(0,16):""}/></label>
          </div>
          <label>Reason if rejected<input name="loss_reason" className="field"/></label>
          <label>Notes<textarea className="field" name="notes" defaultValue={row.notes} /></label>
          <label>Follow up<input className="field" type="date" name="follow_up" defaultValue={row.follow_up || ""}/></label>
          <div className="flex gap-4">{["Save","Enrol","Reject"].map(action=>
            <button key={action} disabled={busy} className="btn-secondary" value={action}>{action}</button>)}</div>
        </> : <p>{row.stage} · {row.lead_source} · {row.loss_reason || row.notes}</p>}
      </form>)}
    <div className="flex gap-4">
      <button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>Page {page+1}
      <button disabled={rows?.length!==20} onClick={()=>setPage(page+1)}>Next</button>
    </div>
    {guardianAccess && <form className="panel p-4 space-y-3" onSubmit={e=>submit(e,null)}>
      <h3 className="font-bold">Guardian access</h3>
      <p>Verify the guardian’s email before granting access to a child’s grades and fees. Select a student from the current Students page.</p>
      <select name="student_id" required aria-label="Student" className="field" defaultValue="">
        <option value="">Choose student</option>
        {students.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.roll_no || s.guardian_phone}</option>)}
      </select>
      <input required type="email" className="field" name="email" placeholder="Guardian email" aria-label="Guardian email"/>
      <div className="flex gap-4">{["Grant access","Revoke access"].map(action=>
        <button disabled={busy} key={action} value={action} className="btn-secondary">{action}</button>)}</div>
    </form>}
  </section>;
}
