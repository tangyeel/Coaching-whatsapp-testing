import {computeInvoiceTotals} from "./feePackages.mjs";

const months={monthly:1,quarterly:3,half_yearly:6,yearly:12,one_time:0,custom:0};
function money(value){
  const input=String(value);
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(input)) throw new Error("Enter a valid rupee amount with up to two decimal places.");
  return Math.round(Number(input)*100);
}
function checkDate(day){
  if(typeof day!=="string" || !/^20\d\d-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day)
    throw new Error("Check the instalment dates.");
}
export function billingSchedule(input,institute){
  if(!Object.hasOwn(months,input.period)) throw new Error("Choose a billing frequency.");
  const count=Number(input.count);
  if(!Number.isInteger(count)||count<1||count>36||(input.period==="one_time"&&count!==1))
    throw new Error("Choose 1 to 36 instalments or one for a one-time fee.");
  const base=money(input.total);
  const deduction=input.discount_type==="percent"
    ? Math.round(base*money(input.discount||0)/10000) : money(input.discount||0);
  const net=base-deduction;
  if(net<count || net>2147483647) throw new Error("Check the total and concession.");
  const each=Math.floor(net/count);
  const custom=input.period==="custom";
  if(custom && (!Array.isArray(input.dates)||input.dates.length!==count)) throw new Error("Enter one date per instalment.");
  if(!custom) checkDate(input.start);
  return Array.from({length:count},(_,i)=>{
    let date;
    if(custom){
      date=input.dates[i];
      checkDate(date);
      if(i && date<=input.dates[i-1]) throw new Error("Dates must be in increasing order.");
    } else {
      const [year,month,day]=input.start.split("-").map(Number);
      const next=month-1+i*months[input.period];
      const last=new Date(Date.UTC(year,next+1,0)).getUTCDate();
      date=new Date(Date.UTC(year,next,Math.min(last,day))).toISOString().slice(0,10);
    }
    const subtotal=i===count-1 ? net-each*i : each;
    return {date,...computeInvoiceTotals(subtotal,institute)};
  });
}
