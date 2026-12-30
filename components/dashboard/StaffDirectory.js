"use client";

import {useEffect,useState} from "react";

const labels={institute_admin:"Institute admin",accountant:"Accountant",receptionist:"Receptionist"};

export default function StaffDirectory({profile}){
  const [rows,setRows]=useState([]);
  const [notice,setNotice]=useState("");
  const [link,setLink]=useState("");
  const [revoking,setRevoking]=useState(null);
  const [busy,setBusy]=useState(false);
  const [version,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    fetch("/api/staff").then(async res=>{
      if(!res.ok) throw new Error();
      const json=await res.json();
      if(active) setRows(json.data);
    }).catch(()=>{if(active) setNotice("Unable to load staff.");});
    return ()=>{active=false;};
  },[version]);

  async function submit(e){
    e.preventDefault();
    if(busy) return;
    const form=e.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    if(revoking) body.id=revoking.id;
    if(body.role==="institute_admin" && !window.confirm("Give "+body.email+" full institute administrator access?")) return;
    setBusy(true);
    setLink("");
    setNotice("");
    try {
      const res=await fetch("/api/staff",{method:revoking?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await res.json();
      if(!res.ok) throw new Error(result.error);
      setLink(result.link || "");
      setNotice(revoking?"Access revoked.":"Share this single-use link privately after checking the recipient. It expires within one hour.");
      setRevoking(null);
      form.reset();
      reload(v=>v+1);
    } catch(err){setNotice(err.message);}
    finally {form.elements.password.value="";setBusy(false);}
  }

  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">Staff access</h1>
    <p className="text-light-muted">Additional accounts are optional. Institute admins can manage every institute task. Manage faculty under Teachers.</p>
    <form onSubmit={submit} className="panel grid gap-4 p-5" autoComplete="off">
      {revoking?<p>Revoke access for {revoking.full_name} ({revoking.email})?</p>:<>
        <label>Staff name<input className="field" required name="full_name" maxLength={100}/></label>
        <label>Email<input className="field" required type="email" name="email"/></label>
        <label>Role<select aria-label="Role" className="field" name="role" defaultValue="receptionist">
          {Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
      </>}
      <label>Your admin password<input className="field" type="password" required autoComplete="current-password" name="password"/></label>
      <button disabled={busy} className="btn-secondary">{revoking?"Confirm revocation":"Create private invitation"}</button>
      {revoking&&<button disabled={busy} className="btn-secondary" type="button" onClick={()=>setRevoking(null)}>Cancel</button>}
    </form>
    <p role="status">{notice}</p>
    {link&&<div className="panel p-4">
      <input aria-label="Private invitation" className="field" readOnly value={link} onFocus={e=>e.target.select()}/>
      <button className="btn-secondary" onClick={()=>setLink("")}>Hide link</button>
    </div>}
    {rows.map(row=>{
      const invite=row.staff_invitations;
      const waiting=invite&&!invite.accepted_at&&!invite.revoked_at;
      const status=row.is_active?"Active":waiting?(Date.parse(invite.expires_at)>Date.now()?"Invited":"Expired"):"Revoked";
      return <article className="panel flex flex-wrap items-center justify-between gap-3 p-4" key={row.id}>
        <div className="break-all"><strong>{row.full_name}</strong> · {labels[row.role]} · {status}<p>{row.email}</p></div>
        {(row.is_active||waiting)&&row.id!==profile.id&&<button className="btn-secondary" disabled={busy}
          onClick={()=>{setRevoking(row);setLink("");setNotice("");window.scrollTo(0,0);}}>Revoke access</button>}
      </article>;
    })}
  </section>;
}
