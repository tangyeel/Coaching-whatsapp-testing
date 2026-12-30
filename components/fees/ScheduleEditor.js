"use client";
import {useEffect,useState} from "react";
import {formatCurrency} from "@/lib/money.mjs";
import {PACKAGE_PERIODS} from "@/lib/feePackages.mjs";

export default function ScheduleEditor(){
  const [students,setStudents]=useState([]);
  const [plans,setPlans]=useState([]);
  const [period,setPeriod]=useState("monthly");
  const [preview,setPreview]=useState(null);
  const [notice,setNotice]=useState("");
  const [page,setPage]=useState(0);
  const [version,refresh]=useState(0);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let active=true;
    Promise.all(["/api/students","/api/fees/schedules?page="+page].map(async url=>{
      const res=await fetch(url);
      if(!res.ok) throw new Error();
      return (await res.json()).data;
    })).then(([people,rows])=>{
      if(active){setStudents(people);setPlans(rows);}
    }).catch(()=>{if(active)setNotice("Unable to load schedules. Refresh to retry.");});
    return ()=>{active=false;};
  },[page,version]);

  async function change(body){
    if(busy) return;
    if(body.action==="stop"&&!window.confirm("Stop all remaining instalments? Issued invoices stay on the ledger.")) return;
    if(body.action==="resume"&&!window.confirm("Resume billing including any missed instalments?")) return;
    setBusy(true);
    setNotice("");
    try{
      const res=await fetch("/api/fees/schedules",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await res.json();
      if(!res.ok) throw new Error(result.error);
      if(result.items) setPreview(result.items);
      else {
        setPreview(null);
        setPage(0);
        refresh(v=>v+1);
        setNotice("Schedule saved. Due instalments issue during daily maintenance.");
      }
    } catch(error){setNotice(error.message);}
    finally {setBusy(false);}
  }
  function submit(event){
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    if(period==="custom") fields.dates=fields.dates.split(",").map(value=>value.trim());
    if(period==="one_time") fields.count=1;
    change({...fields,action:preview?"create":"preview",preview});
  }

  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">Fee schedules</h1>
    <p>Divide one course fee into instalments. The total is before tax. Pausing defers billing until you resume.</p>
    <form onSubmit={submit} onChange={()=>setPreview(null)} className="panel space-y-4 p-4">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label>Student<select className="field" name="student_id" required defaultValue="">
          <option value="">Choose a student</option>
          {students.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.roll_no || s.guardian_phone}</option>)}
        </select></label>
        <label>Invoice title<input className="field" name="title" required maxLength={100}/></label>
        <label>Course total (₹)<input className="field" inputMode="decimal" name="total" required/></label>
        <label>Frequency<select className="field" name="period" value={period} onChange={e=>setPeriod(e.target.value)}>
          {PACKAGE_PERIODS.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}
          <option value="custom">Custom dates</option>
        </select></label>
        {period!=="one_time"&&<label>Instalments<input className="field" name="count" type="number" min="1" max="36" required defaultValue={12}/></label>}
        {period==="custom"?<label>Dates, separated by commas<input className="field" name="dates" placeholder="YYYY-MM-DD, YYYY-MM-DD" required/></label>
          :<label>First due date<input className="field" type="date" name="start" required/></label>}
        <label>Concession<input className="field" inputMode="decimal" name="discount" defaultValue="0"/></label>
        <label>Concession type<select name="discount_type" className="field"><option value="fixed">Rupees</option><option value="percent">Percentage</option></select></label>
      </fieldset>
      {preview&&<div className="tnum space-y-1">
        {preview.map(item=><p key={item.date}>{item.date} · {formatCurrency(item.total)} including {formatCurrency(item.gst)} GST</p>)}
        <strong>Total {formatCurrency(preview.reduce((sum,item)=>sum+item.total,0))}</strong>
      </div>}
      <button className="btn-secondary" disabled={busy}>{preview?"Activate schedule":"Preview instalments"}</button>
    </form>
    <p role="status">{notice}</p>
    {plans.map(plan=><article key={plan.id} className="panel space-y-2 p-4">
      <strong>{plan.student?.full_name} · {plan.title}</strong>
      <p>{plan.state} · {plan.next_index} issued {plan.next_due&&plan.state!=="stopped"?" · Next due "+plan.next_due:""}</p>
      {plan.failure_code&&<p className="text-danger">Check the enrolment and ledger before resuming.</p>}
      {["active","paused"].includes(plan.state)&&<div className="flex gap-3">
        <button className="btn-secondary" disabled={busy} onClick={()=>change({action:plan.state==="active"?"pause":"resume",id:plan.id})}>{plan.state==="active"?"Pause":"Resume"}</button>
        <button className="btn-secondary" disabled={busy} onClick={()=>change({action:"stop",id:plan.id})}>Stop</button>
      </div>}
    </article>)}
    <div className="flex gap-4"><button className="btn-secondary" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
      <button className="btn-secondary" disabled={plans.length<25} onClick={()=>setPage(page+1)}>Next</button></div>
  </section>;
}
