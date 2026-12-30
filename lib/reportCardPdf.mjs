// Minimal pure-JS PDF report card renderer. It uses the standard Helvetica
// fonts, so the server needs no browser and no extra package. The page is a
// white sheet with black ink and the institute accent only on the top rule
// and crest bar, matching the printable report card in the portal.

import { formatDay } from "./whatsappAlerts.mjs";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const INK = [0.07, 0.07, 0.07];
const MUTED = [0.38, 0.38, 0.38];
const LINE = [0.82, 0.82, 0.82];
const PAPER = [1, 1, 1];

function cleanText(value) {
  const text = String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u20B9/g, "Rs.")
    .replace(/\u2026/g, "...");
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === 10 || code === 13 || code === 9) out += " ";
    else if (code >= 32 && code <= 255 && !(code >= 127 && code <= 159)) out += ch;
    else out += "?";
  }
  return out;
}

function escapePdf(text) {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function hexToRgb(hex, fallback = [0.13, 0.81, 0.27]) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!match) return fallback;
  const n = parseInt(match[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgb(color) {
  return color.map((v) => Number(v).toFixed(3)).join(" ");
}

function estimateWidth(text, size, bold) {
  return cleanText(text).length * size * (bold ? 0.56 : 0.52);
}

function fit(text, maxWidth, size, bold) {
  const oneLine = cleanText(text);
  if (estimateWidth(oneLine, size, bold) <= maxWidth) return oneLine;
  let cut = oneLine;
  while (cut.length > 1 && estimateWidth(`${cut}...`, size, bold) > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

function wrap(text, maxWidth, size, bold = false) {
  const words = cleanText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && estimateWidth(next, size, bold) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function textCommand(text, x, y, size, { bold = false, color = INK } = {}) {
  return `BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdf(cleanText(text))}) Tj ET`;
}

function rightTextCommand(text, rightX, y, size, options = {}) {
  const width = estimateWidth(text, size, Boolean(options.bold));
  return textCommand(text, rightX - width, y, size, options);
}

function fillRect(x, y, w, h, color) {
  return `q ${rgb(color)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`;
}

function strokeRect(x, y, w, h, color = LINE, width = 0.7) {
  return `q ${rgb(color)} RG ${width} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`;
}

function lineCommand(x1, y1, x2, y2, color = LINE, width = 0.7) {
  return `q ${rgb(color)} RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`;
}

function gradeFromPercent(percent) {
  if (percent >= 90) return "A+";
  if (percent >= 80) return "A";
  if (percent >= 70) return "B+";
  if (percent >= 60) return "B";
  if (percent >= 50) return "C";
  if (percent >= 40) return "D";
  return "E";
}

function normalizeResults(results) {
  const valid = (results || []).filter((row) => {
    if (!row || !row.assessment) return false;
    const marks = Number(row.marks_obtained);
    const max = Number(row.assessment.max_marks);
    return Number.isFinite(marks) && marks >= 0 && Number.isFinite(max) && max > 0;
  });
  return [...valid].sort((a, b) =>
    String(b.assessment?.date || "").localeCompare(String(a.assessment?.date || ""))
  );
}

export function renderReportCardPdf({ institute = {}, student = {}, attendance = {}, results = [], issuedAt } = {}) {
  const accent = hexToRgb(institute.banner_color);
  const resultRows = normalizeResults(results);
  const active = Number(attendance.active ?? attendance.total ?? 0);
  const present = Number(attendance.present ?? 0);
  const holidays = Number(attendance.holidays ?? 0);
  const attendancePct = active > 0 ? Math.round((present / active) * 100) : null;

  let totalObtained = 0;
  let totalMax = 0;
  resultRows.forEach((row) => {
    totalObtained += Number(row.marks_obtained);
    totalMax += Number(row.assessment.max_marks);
  });
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

  const issuedIso = issuedAt ? new Date(issuedAt) : new Date();
  const issuedLabel = formatDay(issuedIso) || formatDay(new Date());
  const commandList = [];

  // Paper and top accent rule.
  commandList.push(fillRect(0, 0, PAGE_W, PAGE_H, PAPER));
  commandList.push(fillRect(0, PAGE_H - 6, PAGE_W, 6, accent));

  // Header. The uploaded institute logo sits left of the name, name and
  // contact lines shift right when a logo is present.
  const headerTop = PAGE_H - 38;
  const logo = institute.logo && institute.logo.width > 0 && institute.logo.height > 0
    ? institute.logo
    : null;
  let headerX = MARGIN;
  if (logo) {
    const box = 40;
    const scale = Math.min(box / logo.width, box / logo.height);
    const drawW = logo.width * scale;
    const drawH = logo.height * scale;
    const logoX = MARGIN + (box - drawW) / 2;
    const logoY = PAGE_H - 34 - drawH;
    commandList.push(
      `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${logoX.toFixed(2)} ${logoY.toFixed(2)} cm /Im1 Do Q`
    );
    headerX = MARGIN + box + 12;
  }
  const headerWidth = PAGE_W - MARGIN - 112 - headerX;
  commandList.push(
    textCommand(
      fit(institute.name || "Educational Institute", headerWidth, 18, true),
      headerX,
      headerTop,
      18,
      { bold: true }
    )
  );
  if (institute.address) {
    commandList.push(
      textCommand(
        fit(institute.address, headerWidth, 9, false),
        headerX,
        headerTop - 16,
        9,
        { color: MUTED }
      )
    );
  }
  if (institute.contact_phone) {
    commandList.push(
      textCommand(
        `Contact: ${institute.contact_phone}`,
        headerX,
        headerTop - 29,
        9,
        { color: MUTED }
      )
    );
  }
  commandList.push(
    rightTextCommand("PROGRESS REPORT CARD", PAGE_W - MARGIN, headerTop, 9, { bold: true })
  );
  commandList.push(
    rightTextCommand(`Issued: ${issuedLabel}`, PAGE_W - MARGIN, headerTop - 16, 9, { color: MUTED })
  );

  const dividerY = PAGE_H - 104;
  commandList.push(lineCommand(MARGIN, dividerY, PAGE_W - MARGIN, dividerY, LINE, 1));

  // Student block.
  const labelColor = { color: MUTED };
  const blockTop = dividerY - 20;
  commandList.push(textCommand("STUDENT NAME", MARGIN, blockTop, 7.5, { bold: true, ...labelColor }));
  commandList.push(
    textCommand(
      fit(student.full_name || "Student", 280, 14, true),
      MARGIN,
      blockTop - 17,
      14,
      { bold: true }
    )
  );
  const rollBatch = `${student.roll_no ? `#${student.roll_no} - ` : ""}${student.batch_name || "General"}`;
  commandList.push(
    textCommand("ROLL NO & BATCH", 360, blockTop, 7.5, { bold: true, ...labelColor })
  );
  commandList.push(
    textCommand(fit(rollBatch, PAGE_W - MARGIN - 360, 10, false), 360, blockTop - 16, 10)
  );

  const guardianLine = student.guardian_name
    ? `${student.guardian_name}${student.guardian_phone ? ` (${student.guardian_phone})` : ""}`
    : student.guardian_phone || "-";
  commandList.push(
    textCommand("GUARDIAN CORRESPONDENCE", MARGIN, blockTop - 42, 7.5, { bold: true, ...labelColor })
  );
  commandList.push(
    textCommand(fit(guardianLine, 320, 10, false), MARGIN, blockTop - 58, 10)
  );

  // Summary boxes.
  const boxTop = PAGE_H - 232;
  const boxH = 62;
  const boxGap = 11;
  const boxW = (PAGE_W - MARGIN * 2 - boxGap) / 2;

  const attendanceBoxX = MARGIN;
  commandList.push(strokeRect(attendanceBoxX, boxTop - boxH, boxW, boxH));
  commandList.push(fillRect(attendanceBoxX, boxTop - boxH, 3, boxH, accent));
  commandList.push(
    textCommand("ATTENDANCE RECORD", attendanceBoxX + 12, boxTop - 16, 7.5, { bold: true })
  );
  commandList.push(
    textCommand(
      `${present} present of ${active} active classes`,
      attendanceBoxX + 12,
      boxTop - 30,
      9,
      { color: MUTED }
    )
  );
  commandList.push(
    textCommand(`${holidays} holidays excluded`, attendanceBoxX + 12, boxTop - 44, 7.5, {
      color: MUTED,
    })
  );
  commandList.push(
    rightTextCommand(attendancePct === null ? "--" : attendancePct+"%", attendanceBoxX + boxW - 12, boxTop - 32, 22, { bold: true })
  );

  const marksBoxX = MARGIN + boxW + boxGap;
  commandList.push(strokeRect(marksBoxX, boxTop - boxH, boxW, boxH));
  commandList.push(fillRect(marksBoxX, boxTop - boxH, 3, boxH, INK));
  commandList.push(
    textCommand("AGGREGATE SCORE", marksBoxX + 12, boxTop - 16, 7.5, { bold: true })
  );
  commandList.push(
    textCommand(
      `${totalObtained} / ${totalMax} marks obtained`,
      marksBoxX + 12,
      boxTop - 30,
      9,
      { color: MUTED }
    )
  );
  commandList.push(
    textCommand(
      `Across ${resultRows.length} assessment${resultRows.length === 1 ? "" : "s"}`,
      marksBoxX + 12,
      boxTop - 44,
      7.5,
      { color: MUTED }
    )
  );
  commandList.push(
    rightTextCommand(`${overallPct}%`, marksBoxX + boxW - 12, boxTop - 32, 22, { bold: true })
  );

  // Marks table.
  const tableTitleY = boxTop - boxH - 28;
  commandList.push(
    textCommand("EXAMINATION & TEST LEDGER", MARGIN, tableTitleY, 8, { bold: true })
  );

  const colDate = MARGIN;
  const colTitle = 118;
  const colSubject = 306;
  const colMaxRight = 438;
  const colObtainedRight = 488;
  const colGradeRight = PAGE_W - MARGIN;

  const headY = tableTitleY - 18;
  commandList.push(textCommand("DATE", colDate, headY, 7.5, { bold: true, color: MUTED }));
  commandList.push(textCommand("ASSESSMENT", colTitle, headY, 7.5, { bold: true, color: MUTED }));
  commandList.push(textCommand("SUBJECT", colSubject, headY, 7.5, { bold: true, color: MUTED }));
  commandList.push(rightTextCommand("MAX", colMaxRight, headY, 7.5, { bold: true, color: MUTED }));
  commandList.push(
    rightTextCommand("OBTAINED", colObtainedRight, headY, 7.5, { bold: true, color: MUTED })
  );
  commandList.push(rightTextCommand("GRADE", colGradeRight, headY, 7.5, { bold: true, color: MUTED }));
  commandList.push(lineCommand(MARGIN, headY - 5, PAGE_W - MARGIN, headY - 5, LINE, 0.8));

  const footerLineY = PAGE_H - 730;
  const rowHeight = 18;
  const maxRows = Math.max(1, Math.floor((headY - 12 - (footerLineY + 12)) / rowHeight));
  const visibleRows = resultRows.slice(0, maxRows);
  let rowY = headY - 21;

  if (visibleRows.length === 0) {
    commandList.push(
      textCommand("No assessment results recorded for this student yet.", MARGIN, rowY, 9, {
        color: MUTED,
      })
    );
  } else {
    visibleRows.forEach((row) => {
      const assessment = row.assessment;
      const obtained = Number(row.marks_obtained);
      const max = Number(assessment.max_marks);
      const percent = Math.round((obtained / max) * 100);
      const grade = row.grade || gradeFromPercent(percent);
      const dateLabel = assessment.date ? formatDay(assessment.date) : "-";
      commandList.push(textCommand(dateLabel, colDate, rowY, 8.5, { color: MUTED }));
      commandList.push(textCommand(fit(assessment.title || "-", 180, 8.5, true), colTitle, rowY, 8.5, { bold: true }));
      commandList.push(
        textCommand(fit(assessment.subject || "-", 78, 8.5, false), colSubject, rowY, 8.5, {
          color: MUTED,
        })
      );
      commandList.push(rightTextCommand(String(max), colMaxRight, rowY, 8.5, { color: MUTED }));
      commandList.push(
        rightTextCommand(String(obtained), colObtainedRight, rowY, 8.5, { bold: true })
      );
      commandList.push(rightTextCommand(String(grade), colGradeRight, rowY, 8.5));
      commandList.push(lineCommand(MARGIN, rowY - 5, PAGE_W - MARGIN, rowY - 5, [0.91, 0.91, 0.91], 0.5));
      rowY -= rowHeight;
    });

    if (resultRows.length > visibleRows.length) {
      commandList.push(
        textCommand(
          `Showing latest ${visibleRows.length} of ${resultRows.length} assessments.`,
          MARGIN,
          Math.max(rowY, footerLineY + 16),
          7.5,
          { color: MUTED }
        )
      );
    }
  }

  // Footer: faculty note and signature line.
  commandList.push(lineCommand(MARGIN, footerLineY, PAGE_W - MARGIN, footerLineY, [0.88, 0.88, 0.88], 0.8));

  const facultyNote =
    attendancePct === null ? "No attendance recorded." : attendancePct >= 85 && overallPct >= 75
      ? "Demonstrates steady attendance and strong conceptual mastery across assessments."
      : attendancePct < 75
      ? "Attendance is below target. Consistent class presence is advised to support test scores."
      : "Steady progress. Continued revision and regular practice assessments will sharpen results.";

  const noteTop = footerLineY - 20;
  commandList.push(
    textCommand("FACULTY MARGIN NOTE", MARGIN, noteTop, 7.5, { bold: true, color: MUTED })
  );
  fillRect(MARGIN, noteTop - 12, 2.5, 38, accent);
  wrap(facultyNote, 300, 9, false).forEach((line, index) => {
    commandList.push(textCommand(line, MARGIN + 10, noteTop - 13 - index * 13, 9));
  });

  const sigX = PAGE_W - MARGIN - 150;
  commandList.push(lineCommand(sigX, footerLineY - 34, PAGE_W - MARGIN, footerLineY - 34, [0.6, 0.6, 0.6], 0.7));
  commandList.push(
    textCommand("Authorized Signatory / Faculty", sigX, footerLineY - 47, 8, { color: MUTED })
  );
  commandList.push(
    textCommand(
      `Computer-generated report card issued on ${issuedLabel}.`,
      MARGIN,
      28,
      7.5,
      { color: MUTED }
    )
  );

  const content = commandList.join("\n");

  const xObjectEntry = logo ? " /XObject << /Im1 7 0 R >>" : "";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >>${xObjectEntry} >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];

  if (logo) {
    if (logo.type === "jpeg") {
      const colorSpace = logo.components === 1 ? "/DeviceGray" : "/DeviceRGB";
      objects.push(
        `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.data.length} >>\nstream\n${logo.data.toString("latin1")}\nendstream`
      );
    } else {
      const maskEntry = logo.smask ? " /SMask 8 0 R" : "";
      objects.push(
        `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${maskEntry} /Length ${logo.data.length} >>\nstream\n${logo.data.toString("latin1")}\nendstream`
      );
      if (logo.smask) {
        objects.push(
          `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${logo.smask.length} >>\nstream\n${logo.smask.toString("latin1")}\nendstream`
        );
      }
    }
  }

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
