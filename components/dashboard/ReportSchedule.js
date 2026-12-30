"use client";
import {useState} from "react";

export default function ReportSchedule({initial}){
  const [next,setNext]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  async function toggle(){
    if(!next&&!window.confirm("Publish a summary of recorded marks and attendance to linked guardians each month, starting with the current month?")) return;
    setBusy(true);
    setError(false);
    try {
      const res=await fetch("/api/reports/periods",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:!next})});
      if(!res.ok) throw new Error();
      setNext((await res.json()).next);
    } catch {setError(true);}
    finally {setBusy(false);}
  }
  return <section className="panel mb-5 space-y-3 p-4">
    <h2 className="text-lg font-bold">Monthly parent reports</h2>
    <p>Publish recorded results and attendance in the parent portal after each month closes. Missing tests are omitted. Later corrections do not change published snapshots.</p>
    {next&&<p>Next reporting month · {next.slice(0,7)}</p>}
    <button className="btn-secondary" disabled={busy} onClick={toggle}>{next?"Pause monthly reports":"Enable monthly reports"}</button>
    {error&&<p role="alert">Unable to update reports. Refresh to retry.</p>}
  </section>;
}
