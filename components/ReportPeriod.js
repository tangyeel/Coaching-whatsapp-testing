"use client";
import {useState} from "react";

export default function ReportPeriod({value="",onApply}) {
  const [mode,setMode] = useState("custom");
  const params = new URLSearchParams(value);
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    let {from,to} = fields;
    if (mode==="month") {
      from = fields.month+"-01";
      const [year,month] = fields.month.split("-").map(Number);
      to = new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
    } else if (mode==="year") {
      from = fields.year+"-04-01";
      to = (Number(fields.year)+1)+"-03-31";
    }
    onApply(new URLSearchParams({from,to}).toString());
  }
  return <form className="no-print flex flex-wrap gap-2 items-center p-2 text-sm" onSubmit={submit}>
    <select className="bg-surface-1" aria-label="Report period" value={mode} onChange={e=>setMode(e.target.value)}>
      <option value="custom">Date range</option><option value="month">Month</option><option value="year">Academic year from April</option>
    </select>
    {mode==="month" ? <input aria-label="Month" className="bg-surface-1" required type="month" name="month"/> :
      mode==="year" ? <input aria-label="Starting year" className="bg-surface-1" required type="number" min="1900" max="9998" name="year"/> :
      ["from","to"].map(key=><label key={key}>{key} <input className="bg-surface-1" type="date" required name={key} defaultValue={params.get(key)||""}/></label>)}
    <button className="btn-secondary">Apply</button>
    <button type="button" onClick={()=>onApply("")}>Reset</button>
  </form>;
}
