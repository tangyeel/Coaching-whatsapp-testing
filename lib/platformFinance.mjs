// Platform subscription records only. Service end dates are exclusive.
export function platformSummary(rows,expenses,month){
  const start=Date.parse(month+"-01");
  const end=new Date(start).setUTCMonth(new Date(start).getUTCMonth()+1);
  let received=0,estimated=0,earned=0,unallocated=0;
  for(const row of rows){
    if(row.status!=="paid"||row.currency!=="INR")continue;
    const value=Number(row.amount_paise);
    const when=Date.parse(row.collected_at||row.created_at)+19800000;
    const inMonth=when>=start&&when<end;
    if(inMonth){
      received+=value;
      if(!row.collected_at) estimated+=value;
    }
    const first=Date.parse(row.billing_period_start),last=Date.parse(row.billing_period_end);
    if(!(last>first)){
      if(inMonth) unallocated+=value;
      continue;
    }
    // Cumulative rounding keeps the last paise when adding individual months.
    const accrued=at=>Math.round(value*Math.max(0,Math.min(1,(at-first)/(last-first))));
    earned+=accrued(end)-accrued(start);
  }
  const spent=expenses.filter(row=>row.paid_on.startsWith(month)).reduce((n,row)=>n+Number(row.amount_paise),0);
  return {received,estimated,earned,unallocated,spent,cash:received-spent,profit:earned-spent,
    margin:earned>0?Math.round(1000*(earned-spent)/earned)/10:null};
}
