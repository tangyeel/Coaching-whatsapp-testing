// A student contributes one weighted percentage per batch and subject.
// Missing observations never enter the denominator.
export function subjectStats(tests){
  const groups=new Map();
  for(const test of tests){
    const maximum=Number(test.max_marks);
    if(!(maximum>0)) continue;
    const subject=test.subject?.trim() || "General";
    const key=JSON.stringify([test.batch_id,subject.toLowerCase()]);
    for(const record of test.results||[]){
      const score=Number(record.marks_obtained);
      if(record.marks_obtained==null || !Number.isFinite(score)) continue;
      if(!groups.has(key)) groups.set(key,{subject,batch:test.batches?.name,batchId:test.batch_id,people:new Map()});
      const group=groups.get(key);
      const person=group.people.get(record.student_id)||{id:record.student_id,name:record.student?.full_name,
        earned:0,possible:0,results:[]};
      person.earned+=score;
      person.possible+=maximum;
      person.results.push({date:test.date,title:test.title,score,maximum});
      group.people.set(person.id,person);
    }
  }
  const round=n=>Math.round(n*10)/10;
  return Array.from(groups.values(),({people,...group})=>{
    const learners=Array.from(people.values(),person=>{
      person.results.sort((a,b)=>a.date.localeCompare(b.date));
      return {...person,percentage:round(100*person.earned/person.possible)};
    });
    const scores=learners.map(p=>p.percentage).sort((a,b)=>a-b);
    const n=scores.length;
    return {...group,learners,average:round(scores.reduce((a,b)=>a+b,0)/n),
      median:round((scores[Math.floor((n-1)/2)]+scores[Math.floor(n/2)])/2),
      lowest:scores[0],highest:scores[n-1]};
  });
}
