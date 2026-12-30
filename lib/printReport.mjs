import PDFDocument from "pdfkit";
import path from "node:path";
import {finished} from "node:stream/promises";
import {renderReportCardPdf} from "./reportCardPdf.mjs";
import {attendancePercent} from "./attendanceStats.mjs";
import {formatDay} from "./whatsappAlerts.mjs";

export async function printReport(input) {
  const {institute,student,attendance,results} = input;
  const rows = results.filter(row=>row.assessment && row.marks_obtained!=null)
    .sort((a,b)=>String(b.assessment.date).localeCompare(String(a.assessment.date)));
  const {logo,...details} = institute;
  if (rows.length<=8 && !/[^\x00-\xff]/.test(JSON.stringify([details,student,rows]))) {
    return renderReportCardPdf(input);
  }
  const doc = new PDFDocument({size:"A4",margin:48,font:null});
  const chunks=[];
  doc.on("data",chunk=>chunks.push(chunk));
  const done=finished(doc);
  doc.registerFont("latin",path.join(process.cwd(),"node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff"));
  doc.registerFont("dev",path.join(process.cwd(),"node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff"));
  function line(value,size=11,color="#1a212b") {
    const parts = String(value).replace(/[\r\n\t]/g," ").split(/([\u0900-\u097f\u200c\u200d]+)/u).filter(Boolean);
    doc.fontSize(size).fillColor(color);
    parts.forEach((text,index)=>doc.font(/[\u0900-\u097f]/u.test(text)?"dev":"latin")
      .text(text,{continued:index<parts.length-1,lineGap:3}));
    doc.moveDown(0.35);
  }
  function heading(){
    doc.rect(48,36,499,3).fill("#16734a");
    line(institute.name,17);
    line(student.full_name+"  /  "+student.batch_name+"  /  "+(student.roll_no || "—"),13);
    line("Progress report     ·     "+formatDay(new Date()),10,"#485262");
  }
  if (logo?.type==="jpeg") {doc.image(logo.data,48,48,{fit:[46,46]});doc.y=104;}
  heading();
  if (student.guardian_name) line("Guardian     "+student.guardian_name);
  const {active,present,holidays}=attendance;
  line(active ? "Attendance     "+present+" / "+active+"     "+attendancePercent(present,active)+"%" : "No attendance recorded.");
  line("Recorded holidays excluded     "+holidays);
  const earned=rows.reduce((n,row)=>n+Number(row.marks_obtained),0);
  const possible=rows.reduce((n,row)=>n+Number(row.assessment.max_marks),0);
  line(possible ? "Overall marks     "+Number(earned.toFixed(2))+" / "+Number(possible.toFixed(2))+"     "+attendancePercent(earned,possible)+"%" : "No marks recorded.",13);
  for (const row of rows) {
    if (doc.y>700) {doc.addPage();heading();}
    const test=row.assessment;
    doc.moveDown(0.4);
    line(formatDay(test.date)+"     ·     "+test.subject+"     ·     "+test.title,11,"#125739");
    line(row.marks_obtained+" / "+test.max_marks+"     "+(row.grade || ""));
    if (row.remarks) line(row.remarks,10);
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}
