"use client";

import {useEffect,useRef,useState} from "react";
import {formatCurrency} from "@/lib/money.mjs";

const labels={received:"Subscriptions received",spent:"Expenses paid",cash:"Cash surplus",
  earned:"Subscription revenue earned",profit:"Estimated operating profit"};

export default function PlatformFinance(){
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const [month,setMonth]=useState(today.slice(0,7));
  const [report,setReport]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [revision,refresh]=useState(0);
  const attempt=useRef(null);
  useEffect(()=>{
    let active=true;
    setReport(null);
    if(month) fetch("/api/admin/expenses?month="+month).then(async response=>{
      if(!response.ok)throw new Error();
      const data=await response.json();
      if(active)setReport(data);
    }).catch(()=>{if(active)setNotice("Could not load the platform ledger.");});
    return ()=>{active=false;};
  },[month,revision]);

  async function record(e){
    e.preventDefault();
    if(busy) return;
    const form=e.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    if(!window.confirm("Record this paid expense? Posted expenses cannot be edited.")) return;
    attempt.current ||= crypto.randomUUID();
    setBusy(true);
    try {
      const response=await fetch("/api/admin/expenses",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...body,id:attempt.current})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error);
      attempt.current=null;
      setMonth(body.paid_on.slice(0,7));
      setNotice("Expense recorded.");
      form.reset();
      refresh(n=>n+1);
    } catch(error){setNotice(error.message);}
    finally {setBusy(false);}
  }

  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">Platform finances</h1>
    <label>Reporting month<input type="month" className="field" value={month} onChange={e=>setMonth(e.target.value)}/></label>
    {report&&<>
      <div className="grid gap-3 sm:grid-cols-3">{Object.entries(labels).map(([key,label])=>
        <div className="panel p-4" key={key}><p>{label}</p><strong className="tnum text-xl">{formatCurrency(report.summary[key])}</strong></div>)}
        <div className="panel p-4">Estimated margin<p className="tnum text-xl">{report.summary.margin==null?"Unavailable":report.summary.margin+"%"}</p></div>
      </div>
      <p className="text-sm text-light-muted">INR subscriptions only. Revenue is spread over service days. Costs count when paid. Estimates exclude tax adjustments and student collections.</p>
      {!!report.summary.estimated&&<p>{formatCurrency(report.summary.estimated)} uses historical entry dates as estimated collection dates.</p>}
      {!!report.summary.unallocated&&<p>{formatCurrency(report.summary.unallocated)} lacks service dates and is excluded from earned revenue.</p>}
    </>}
    <form onSubmit={record} className="panel grid gap-4 p-4 sm:grid-cols-2">
      <label>Paid on<input type="date" name="paid_on" className="field" defaultValue={today} max={today} required/></label>
      <label>Category<select className="field" name="category">{["Domain","Hosting","Messaging","Support","Sales","Other"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Amount paid (₹)<input name="amount" className="field" inputMode="decimal" required/></label>
      <label>Description<input name="description" className="field" maxLength={200} required/></label>
      <button className="btn-secondary" disabled={busy}>Record expense</button>
    </form>
    <p role="status">{notice}</p>
    {report?.expenses.map(row=><div className="panel flex flex-wrap justify-between gap-3 p-4" key={row.id}>
      <p>{row.paid_on} · {row.category} · {row.description}</p><strong className="tnum">{formatCurrency(row.amount_paise)}</strong>
    </div>)}
  </section>;
}
