import {parseIntent} from "./replyHandler.mjs";

const topics=[
  ["attendance","Attendance","उपस्थिति"],
  ["report-card","Marks and monthly reports","अंक और मासिक रिपोर्ट"],
  ["fees","Outstanding fees","बकाया फीस"],
  ["fees","Receipts","रसीद"],
  ["overview","Contact institute","संस्थान से संपर्क"],
];

// Phone ownership alone cannot authorize access to an individual child's records.
export function parentMenu(text,origin){
  const input=String(text||"").trim();
  const hindi=/[\u0900-\u097f]/.test(input);
  const number=input.replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406));
  const intent=parseIntent(input);
  const index=/^[1-5]$/.test(number)?Number(number)-1:
    ({attendance:0,report:1,balance:2,receipt:3})[intent] ??
    topics.findIndex(([,en,hi])=>input===hi||input.toLowerCase()===en.toLowerCase());
  if(intent==="optout") return "Alerts stopped. Reply START to resume.";
  if(intent==="optin") return "Alerts enabled. Reply STOP to unsubscribe.";
  if(index<0) return [
    hindi?"एक विकल्प चुनें":"Reply with a number",
    ...topics.map(([,en,hi],i)=>(i+1)+". "+en+" / "+hi),
    "HELP · STOP · START",
  ].join("\n");
  let destination;
  try{
    const base=new URL(origin);
    if(base.protocol==="https:")destination=base.origin+"/student?tab="+topics[index][0];
  }catch{ /* no configured origin */ }
  if(!destination)return hindi?"कृपया अपने संस्थान से संपर्क करें।":"Please contact your institute for portal access.";
  return [topics[index][hindi?2:1],hindi?"साइन इन करें और विद्यार्थी चुनें।":"Sign in and choose your child.",destination,"HELP · STOP"].join("\n");
}
