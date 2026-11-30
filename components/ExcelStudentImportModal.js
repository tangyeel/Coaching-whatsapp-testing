"use client";
import { useRef, useState } from "react";
import { UploadCloud, AlertCircle, X, FileSpreadsheet, Download, CheckCircle2, ClipboardPaste } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import {
  ROSTER_TEMPLATE_HEADERS,
  mapRosterRow,
  markRosterDuplicates,
} from "@/lib/studentRoster.mjs";

const MAX_ROWS = 500;

/** Small edit-distance check so a typo in a batch name is caught before import. */
function editDistance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const grid = Array.from({ length: rows }, (_, i) => [i, ...Array(cols - 1).fill(0)]);
  for (let j = 0; j < cols; j += 1) grid[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost);
    }
  }
  return grid[rows - 1][cols - 1];
}

const ACTION_LABEL = {
  insert: "New",
  update: "Update",
  skip: "Skip",
  invalid: "Fix",
};

function ActionBadge({ action }) {
  const styles = {
    insert: "text-stamp-ink",
    update: "text-ochre-ink",
    skip: "text-ink-muted",
    invalid: "text-terracotta-ink",
  };
  return (
    <span className={`text-[11px] font-bold uppercase ${styles[action] || "text-ink-muted"}`}>
      {ACTION_LABEL[action] || action}
    </span>
  );
}

export default function ExcelStudentImportModal({
  isOpen,
  onClose,
  batches,
  onImportSuccess,
}) {
  const fileInputRef = useRef(null);
  const [targetBatchId, setTargetBatchId] = useState("");
  const [createMissingBatches, setCreateMissingBatches] = useState(true);
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState([]);
  const [preview, setPreview] = useState(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useDialogKeys(isOpen, onClose);

  if (!isOpen) return null;

  function resetFileState() {
    setParsedRows([]);
    setPreview(null);
    setResult(null);
    setError("");
  }

  async function requestPreview(rows, batchId = targetBatchId, createBatches = createMissingBatches) {
    const validRows = rows.filter((r) => r.is_valid);
    if (validRows.length === 0) {
      setPreview(null);
      return;
    }
    setPreviewing(true);
    setError("");
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          students: rows,
          batch_id: batchId || null,
          create_missing_batches: createBatches,
          dry_run: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Could not check this roster against your student list.");
        setPreview(null);
        return;
      }
      setPreview(json);
    } catch (err) {
      setError(err.message || "Could not check this roster.");
    } finally {
      setPreviewing(false);
    }
  }

  function finalizeRows(rawRows) {
    if (rawRows.length === 0) {
      resetFileState();
      setError("No student rows found in this file.");
      return;
    }
    if (rawRows.length > MAX_ROWS) {
      resetFileState();
      setError(
        `This file has ${rawRows.length} rows. Import up to ${MAX_ROWS} at a time. Split the roster into smaller sheets.`
      );
      return;
    }
    const rows = markRosterDuplicates(rawRows);
    setParsedRows(rows);
    setResult(null);
    requestPreview(rows);
  }

  async function parseWorkbook(buffer, name) {
    const XLSX = await import("xlsx");
    const ext = String(name).split(".").pop()?.toLowerCase();
    const isText = ["csv", "tsv", "txt"].includes(ext);
    const wb = isText
      ? XLSX.read(new TextDecoder().decode(buffer), { type: "string" })
      : XLSX.read(buffer, { type: "array" });

    const rows = [];
    let rowNum = 0;
    for (const sheetName of wb.SheetNames) {
      const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });
      for (const raw of sheetRows) {
        rowNum += 1;
        rows.push({ ...mapRosterRow(raw, rowNum), sheet: sheetName });
      }
    }
    finalizeRows(rows);
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    resetFileState();
    try {
      const buffer = await file.arrayBuffer();
      await parseWorkbook(buffer, file.name);
    } catch (err) {
      setError("Failed to read this file: " + err.message);
    }
    e.target.value = "";
  }

  async function handlePasteParse() {
    if (!pasteText.trim()) {
      setError("Paste some rows first.");
      return;
    }
    setFileName("Pasted rows");
    resetFileState();
    try {
      const buffer = new TextEncoder().encode(pasteText).buffer;
      await parseWorkbook(buffer, "pasted.tsv");
    } catch (err) {
      setError("Failed to read the pasted rows: " + err.message);
    }
  }

  async function handleDownloadTemplate() {
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([
        ROSTER_TEMPLATE_HEADERS,
        ["Aarav Sharma", "9876543210", "101", "Rakesh Sharma", "Class 10 Morning", 2500],
        ["Diya Sharma", "9876543210", "102", "Rakesh Sharma", "Class 10 Morning", 2500],
      ]);
      sheet["!cols"] = [
        { wch: 24 },
        { wch: 16 },
        { wch: 8 },
        { wch: 22 },
        { wch: 22 },
        { wch: 12 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "Students");
      XLSX.writeFile(wb, "student-roster-template.xlsx");
    } catch (err) {
      setError("Could not build the template: " + err.message);
    }
  }

  async function handleImport() {
    const importable = preview?.summary
      ? preview.summary.insert + preview.summary.update
      : 0;
    if (importable === 0) {
      setError("There are no new or updated rows to import.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          students: parsedRows,
          batch_id: targetBatchId || null,
          create_missing_batches: createMissingBatches,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Import failed. Nothing was written.");
        setLoading(false);
        return;
      }
      setResult(json);
      onImportSuccess?.();
    } catch (err) {
      setError(err.message || "An error occurred during import.");
    } finally {
      setLoading(false);
    }
  }

  const knownBatchNames = batches.filter((b) => !b.deleted_at).map((b) => b.name);
  const batchSuggestions = (() => {
    const typedNames = [
      ...new Set(
        parsedRows
          .map((row) => String(row.batch_name || "").trim())
          .filter(Boolean)
      ),
    ];
    const unknown = typedNames.filter(
      (name) => !knownBatchNames.some((known) => known.trim().toLowerCase() === name.toLowerCase())
    );
    return unknown
      .map((typed) => {
        let best = null;
        for (const known of knownBatchNames) {
          const distance = editDistance(typed.toLowerCase(), known.toLowerCase());
          const allowed = Math.min(3, Math.max(1, Math.floor(typed.length / 5)));
          if (distance <= allowed && (!best || distance < best.distance)) {
            best = { name: known, distance };
          }
        }
        return best ? { typed, suggestion: best.name } : null;
      })
      .filter(Boolean);
  })();

  function applyBatchSuggestion(typed, suggestion) {
    const nextRows = parsedRows.map((row) =>
      String(row.batch_name || "").trim().toLowerCase() === typed.toLowerCase()
        ? { ...row, batch_name: suggestion, batch_id: null }
        : row
    );
    setParsedRows(nextRows);
    requestPreview(nextRows);
  }

  const hasBatches = batches.filter((b) => !b.deleted_at).length > 0;
  const actionByRow = new Map((preview?.rows || []).map((r) => [r.rowNum, r]));
  const summary = preview?.summary;
  const localInvalid = parsedRows.filter((r) => !r.is_valid).length;
  const canImport =
    Boolean(summary) && preview?.can_import !== false && summary.insert + summary.update > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div className="panel-strong w-full max-w-3xl overflow-hidden shadow-sheet-lg flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-stamp-ink" />
            <h2 id="excel-import-title" className="font-semibold text-sm text-ink">
              Import Student Roster
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close roster import"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {result ? (
            <div className="space-y-3">
              <div className="p-4 bg-stamp-soft border border-stamp/25 rounded-md flex items-start gap-2">
                <CheckCircle2 className="w-5 h-5 text-stamp-ink shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-ink">Roster imported</div>
                  <p className="text-xs text-ink-muted mt-1 tnum">
                    {result.summary.insert} new · {result.summary.update} updated ·{" "}
                    {result.summary.skip} skipped
                    {result.created_batches?.length
                      ? ` · ${result.created_batches.length} batch created`
                      : ""}
                  </p>
                  {result.update_failed > 0 && (
                    <p className="text-xs text-terracotta-ink mt-1 tnum">
                      {result.update_failed} existing students could not be refreshed. Re-run the
                      import to retry those rows.
                    </p>
                  )}
                </div>
              </div>
              {(result.skipped || []).length > 0 && (
                <div className="border border-rule rounded-md divide-y divide-rule text-xs">
                  {result.skipped.slice(0, 12).map((row) => (
                    <div key={row.rowNum} className="px-3 py-2 flex gap-3">
                      <span className="font-mono text-ink-muted tnum shrink-0">Row {row.rowNum}</span>
                      <span className="text-ink">{row.reason}</span>
                    </div>
                  ))}
                  {result.skipped.length > 12 && (
                    <div className="px-3 py-2 text-ink-muted">
                      and {result.skipped.length - 12} more rows
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  resetFileState();
                  setFileName("");
                }}
                className="w-full min-h-[44px] bg-paper border border-rule-strong text-ink rounded-md text-xs font-semibold"
              >
                Import another file
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="excel-target-batch" className="block text-xs font-semibold text-ink mb-1">
                    Default batch
                  </label>
                  <select
                    id="excel-target-batch"
                    value={targetBatchId}
                    onChange={(e) => {
                      setTargetBatchId(e.target.value);
                      if (parsedRows.length > 0) {
                        requestPreview(parsedRows, e.target.value, createMissingBatches);
                      }
                    }}
                    className="w-full panel px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="">
                      {hasBatches ? "Use a Batch column instead" : "No batches yet"}
                    </option>
                    {batches.filter((b) => !b.deleted_at).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-ink-muted mt-1 leading-snug">
                    Used for rows without a Batch column. Rows with a Batch value always win.
                  </p>
                </div>

                <label className="flex items-start gap-2 text-xs text-ink cursor-pointer min-h-[44px] p-3 border border-rule rounded-md bg-paper">
                  <input
                    type="checkbox"
                    checked={createMissingBatches}
                    onChange={(e) => {
                      setCreateMissingBatches(e.target.checked);
                      if (parsedRows.length > 0) {
                        requestPreview(parsedRows, targetBatchId, e.target.checked);
                      }
                    }}
                    className="mt-0.5 rounded border-rule-strong text-stamp-ink focus:ring-stamp"
                  />
                  <span>
                    Create batches named in the sheet
                    <span className="block text-[11px] text-ink-muted mt-0.5">
                      Off means unknown batch names are reported instead of created.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 border border-dashed border-rule-strong hover:border-stamp rounded-lg p-5 text-center bg-paper hover:bg-well/60"
                >
                  <UploadCloud className="w-6 h-6 text-stamp-ink mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-ink">
                    {fileName || "Choose .xlsx, .xls, .csv or .tsv"}
                  </p>
                  <p className="text-[11px] text-ink-muted mt-1">
                    All sheets are read. Columns: Name, Guardian Phone, Roll No, Guardian Name, Batch,
                    Monthly Fee
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.txt"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </button>

                <div className="flex flex-col gap-2 sm:w-52">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 bg-paper border border-rule-strong rounded-md text-xs font-semibold text-ink"
                  >
                    <Download className="w-3.5 h-3.5 text-stamp-ink" />
                    Download template
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteMode((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 bg-paper border border-rule-strong rounded-md text-xs font-semibold text-ink"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-stamp-ink" />
                    {pasteMode ? "Hide paste box" : "Paste rows"}
                  </button>
                </div>
              </div>

              {pasteMode && (
                <div className="space-y-2">
                  <label htmlFor="roster-paste" className="block text-xs font-semibold text-ink">
                    Paste copied rows (tabs or commas)
                  </label>
                  <textarea
                    id="roster-paste"
                    rows={5}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={"Name\tGuardian Phone\tRoll No\tBatch\nAarav Sharma\t9876543210\t101\tClass 10 Morning"}
                    className="w-full panel px-3 py-2 text-base sm:text-sm font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                  <button
                    type="button"
                    onClick={handlePasteParse}
                    className="min-h-[44px] px-4 bg-ink text-white rounded-md text-xs font-semibold"
                  >
                    Read pasted rows
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span className="font-semibold text-ink tnum">
                      Preview ({parsedRows.length} rows)
                      {previewing && <span className="text-ink-muted font-normal"> · checking roster...</span>}
                    </span>
                    <div className="flex flex-wrap gap-3 text-[11px] tnum">
                      {summary ? (
                        <>
                          <span className="text-stamp-ink font-semibold">{summary.insert} new</span>
                          <span className="text-ochre-ink font-semibold">{summary.update} update</span>
                          <span className="text-ink-muted font-semibold">{summary.skip} skipped</span>
                          {summary.batches_to_create > 0 && (
                            <span className="text-ink-muted">{summary.batches_to_create} batch to create</span>
                          )}
                        </>
                      ) : (
                        <span className="text-ink-muted">{localInvalid} need attention</span>
                      )}
                    </div>
                  </div>

                  {preview?.plan?.students?.allowed === false && (
                    <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink">
                      {preview.plan.students.error}
                    </div>
                  )}
                  {preview?.plan?.batches?.allowed === false && (
                    <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta-ink">
                      {preview.plan.batches.error}
                    </div>
                  )}

                  {batchSuggestions.length > 0 && (
                    <div className="p-3 bg-ochre-soft/60 border border-ochre/25 rounded-md space-y-2 text-xs">
                      <p className="font-semibold text-ochre-ink">
                        Batch names that nearly match an existing batch
                      </p>
                      {batchSuggestions.map((item) => (
                        <div
                          key={item.typed}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-ink">
                            &quot;{item.typed}&quot; is not a batch. Did you mean{" "}
                            <strong>{item.suggestion}</strong>?
                          </span>
                          <button
                            type="button"
                            onClick={() => applyBatchSuggestion(item.typed, item.suggestion)}
                            className="min-h-[36px] px-2.5 rounded-md bg-sheet border border-rule-strong text-[11px] font-semibold text-ink"
                          >
                            Use {item.suggestion}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border border-rule rounded-md overflow-hidden max-h-56 overflow-y-auto text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-well text-ink-muted font-semibold sticky top-0 border-b border-rule">
                        <tr>
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Phone</th>
                          <th className="py-2 px-3">Batch</th>
                          <th className="py-2 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {parsedRows.map((row) => {
                          const remote = actionByRow.get(row.rowNum);
                          const action = !row.is_valid
                            ? "invalid"
                            : remote?.action ||
                              (row.duplicate_in_file ? "skip" : "insert");
                          const reason = !row.is_valid
                            ? row.issues.join("; ")
                            : remote?.reason || "";
                          const ok = action === "insert" || action === "update";
                          return (
                            <tr
                              key={`${row.sheet}-${row.rowNum}`}
                              className={ok ? "hover:bg-paper" : "bg-terracotta-soft/30"}
                            >
                              <td className="py-1.5 px-3 text-ink-muted font-mono tnum">{row.rowNum}</td>
                              <td className="py-1.5 px-3 font-medium text-ink">
                                {row.full_name || "-"}
                                {reason && (
                                  <span className="block text-[11px] font-normal text-terracotta-ink">
                                    {reason}
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-3 font-mono text-ink-muted tnum">
                                {row.guardian_phone
                                  ? row.guardian_phone.replace(/^91/, "")
                                  : "-"}
                              </td>
                              <td className="py-1.5 px-3 text-ink-muted">{row.batch_name || "-"}</td>
                              <td className="py-1.5 px-3 text-right">
                                <ActionBadge action={action} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                </div>
              )}
            </>
          )}
        </div>

        <div className="flex gap-2.5 p-4 border-t border-rule bg-paper">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] bg-sheet border border-rule text-ink rounded-md text-xs font-semibold hover:bg-well"
          >
            {result ? "Close" : "Cancel"}
          </button>
          {!result && (
            <button
              type="button"
              onClick={handleImport}
              disabled={loading || previewing || !canImport}
              className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white rounded-md text-xs font-semibold tnum"
            >
              {loading
                ? "Importing roster..."
                : summary
                ? `Import ${summary.insert + summary.update} students`
                : "Import students"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
