"use client";

import {useEffect,useState} from "react";
import {formatCurrency} from "@/lib/money.mjs";

const endpoint="/api/organizations";
const control="min-h-[44px] rounded-lg bg-surface-2 px-3 text-base sm:text-sm";

function useGroups(){
  const [result,setResult]=useState({});
  const [version,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    setResult({});
    fetch(endpoint,{cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error();
      const {data}=await response.json();
      if(active)setResult({data});
    }).catch(()=>{if(active)setResult({error:true});});
    return ()=>{active=false;};
  },[version]);
  return {...result,retry:()=>reload(v=>v+1)};
}

export function BranchSummary(){
  const {data,retry,error}=useGroups();
  if(error)return <button className={control} onClick={retry}>Retry branch summary</button>;
  if(!data?.branches?.length)return null;
  const total=data.branches.reduce((sum,b)=>({
    name:"Combined",enrolments:sum.enrolments+b.enrolments,paid:sum.paid+b.paid,
    balance:sum.balance+b.balance,attendance:b.attendance.map((n,i)=>n+sum.attendance[i])
  }),{enrolments:0,paid:0,balance:0,attendance:[0,0]});
  return <section className="my-4 rounded-xl bg-surface-1 p-4">
    <h2 className="text-lg font-semibold">{data.name} · Active branches</h2>
    <p className="text-sm text-light-muted">Current enrolments can include the same learner at multiple branches. Invoice totals and recorded attendance cover all dates.</p>
    {[total,...data.branches].map(({name,enrolments,paid,balance,attendance:[present,n]},i)=>
      <div key={i} className="tnum mt-3 grid gap-2 border-t border-light/10 pt-3 sm:grid-cols-5">
        <strong>{name}</strong><span>{enrolments} enrolments</span>
        <span>{formatCurrency(paid)} paid</span><span>{formatCurrency(balance)} outstanding</span>
        <span>{n?(100*present/n).toFixed(1)+"% present":"No attendance"}</span>
      </div>)}
  </section>;
}

export default function BranchGroups({institutes}){
  const {data,error,retry}=useGroups();
  const [branches,select]=useState([]);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [confirmId,confirm]=useState(null);
  if(error)return <button className={control} onClick={retry}>Retry branch directory</button>;
  if(!Array.isArray(data))return <p>Loading branch groups...</p>;
  const taken=new Set(data.flatMap(g=>g.organization_branches.map(b=>b.institute_id)));
  const selected=institutes.filter(i=>branches.includes(i.id));
  async function change(body){
    setBusy(true);
    setNotice("");
    try{
      const response=await fetch(endpoint,{method:body.id?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error);
      select([]);
      confirm(null);
      retry();
      setNotice(body.id?"Group removed. Branch records preserved.":"Branch summary enabled.");
    }catch(e){setNotice(e.message||"Check the branch directory and retry.");}
    finally{setBusy(false);}
  }
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Branch groups</h2>
    <p role="status">{notice}</p>
    {data.map(g=><div className="rounded-xl bg-surface-1 p-4" key={g.id}>
      <strong>{g.name}</strong>
      <p>{g.organization_branches.map(b=>institutes.find(i=>i.id===b.institute_id)?.name||"Unavailable").join(", ")}</p>
      <p>Owner · {institutes.flatMap(i=>i.profiles||[]).find(p=>p.id===g.owner_id)?.email||"Unavailable"}</p>
      {confirmId===g.id?<><button disabled={busy} className={control} onClick={()=>change({id:g.id})}>Confirm removal of group access</button>
        <button className={control} onClick={()=>confirm(null)}>Cancel</button></>:
        <button className={control} onClick={()=>confirm(g.id)}>Unlink branches</button>}
    </div>)}
    <form className="grid gap-3 rounded-xl bg-surface-1 p-4" onSubmit={event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      change({name:fields.get("name"),owner:fields.get("owner"),verified:fields.has("verified"),branches});
    }}>
      <label>Group name <input className={control} required minLength={2} maxLength={80} name="name"/></label>
      <fieldset><legend>Select at least two independent branches</legend>
        {institutes.filter(i=>i.is_active&&!taken.has(i.id)).map(i=>
          <label key={i.id} className="flex min-h-[44px] items-center gap-2">
            <input type="checkbox" checked={branches.includes(i.id)} onChange={e=>select(e.target.checked?[...branches,i.id]:branches.filter(id=>id!==i.id))}/>
            {i.name} ({i.slug})
          </label>)}
      </fieldset>
      <div key={branches.join()} className="grid gap-3">
        <select className={control+" w-full"} name="owner" aria-label="Group owner" required defaultValue=""
          onChange={e=>{e.target.form.elements.verified.checked=false;}}>
          <option value="">Select a verified owner</option>
          {selected.flatMap(i=>(i.profiles||[]).filter(p=>p.role==="institute_admin"&&p.is_active).map(p=>
            <option key={p.id} value={p.id}>{p.email} ({i.name})</option>))}
        </select>
        <label className="min-h-[44px]"><input type="checkbox" required name="verified"/> I verified this owner has permission to view fee, attendance and enrolment totals for {selected.map(i=>i.name).join(", ")||"the selected branches"}.</label>
      </div>
      <button className={control} disabled={busy||branches.length<2}>Link branches</button>
    </form>
  </section>;
}
