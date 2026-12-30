"use client";

import {useEffect,useState} from "react";
import Navbar from "@/components/Navbar";
import AdmissionsTab from "./AdmissionsTab";
import {formatCurrency,formatDate} from "@/lib/utils";

export default function StaffWorkspace({profile,institute,onCollect,revision}){
  const [page,setPage]=useState(0);
  const [rows,setRows]=useState(null);
  const [failure,setFailure]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let current=true;
    setRows(null);
    setFailure(false);
    fetch("/api/staff/workspace?page="+page).then(async response=>{
      if(!response.ok) throw new Error();
      const result=await response.json();
      if(current) setRows(result.data);
    }).catch(()=>{if(current)setFailure(true);});
    return ()=>{current=false;};
  },[page,revision,attempt]);

  return <>
    <Navbar profile={profile} institute={institute}/>
    <main id="main-content" className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      {failure?<button className="btn-secondary" onClick={()=>retry(n=>n+1)}>Unable to load. Retry</button>
        :!rows?<p role="status">Loading workspace…</p>
        :profile.role==="receptionist"?<AdmissionsTab guardianAccess={false} batches={rows} students={[]} onEnrolled={()=>{}}/>
        :<>
          <h1 className="text-2xl font-bold">Outstanding invoices</h1>
          <div className="flex flex-wrap gap-3">
            <a className="btn-secondary" href="/api/fees/export?scope=invoices">Export invoices</a>
            <a className="btn-secondary" href="/api/fees/export?scope=payments">Export payments</a>
          </div>
          {rows.length===0&&<p>No outstanding invoices on this page.</p>}
          {rows.map(inv=><article key={inv.id} className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div><strong>{inv.student?.full_name} · {inv.invoice_no}</strong>
              <p className="text-light-muted">{inv.title} · Due {formatDate(inv.due_date)}</p></div>
            <span className="tnum">{formatCurrency(inv.amount_due-inv.amount_paid)}</span>
            <button className="btn-secondary" onClick={()=>onCollect(inv)}>Collect</button>
          </article>)}
          <div className="flex items-center gap-3">
            <button className="btn-secondary" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
            Page {page+1}
            <button className="btn-secondary" disabled={rows.length<25} onClick={()=>setPage(page+1)}>Next</button>
          </div>
        </>}
    </main>
  </>;
}
