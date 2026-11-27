"use client";
import { useState, useRef, useEffect } from "react";
import { normalizePhone } from "@/lib/utils";
import { UploadCloud, AlertCircle, X, FileSpreadsheet } from "lucide-react";

export default function ExcelStudentImportModal({
  isOpen,
  onClose,
  batches,
  onImportSuccess,
}) {
  const fileInputRef = useRef(null);
  const [targetBatchId, setTargetBatchId] = useState("");
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError("");

    try {
      const XLSX = await import("xlsx");
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const wb = XLSX.read(evt.target?.result, { type: "array" });
          const sheetName = wb.SheetNames[0];
          const rawJson = XLSX.utils.sheet_to_json(wb.Sheets[sheetName]);

          if (rawJson.length === 0) {
            setError("Spreadsheet is empty.");
            return;
          }

          const mapped = rawJson.map((row, idx) => {
            const lowerMap = {};
            Object.keys(row).forEach((k) => {
              const cleanKey = k.toLowerCase().replace(/[^a-z0-9]/g, "");
              lowerMap[cleanKey] = row[k];
            });

            const name = String(
              lowerMap.name || lowerMap.studentname || lowerMap.fullname || ""
            ).trim();
            const rawPhone = String(
              lowerMap.phone ||
                lowerMap.number ||
                lowerMap.whatsapp ||
                lowerMap.guardianphone ||
                ""
            ).trim();
            const roll = String(
              lowerMap.roll || lowerMap.rollno || lowerMap.rollnumber || ""
            ).trim();
            const guardian = String(
              lowerMap.guardian || lowerMap.guardianname || lowerMap.parent || ""
            ).trim();

            const normPhone = normalizePhone(rawPhone);

            return {
              rowNum: idx + 1,
              full_name: name,
              roll_no: roll || null,
              guardian_phone: normPhone,
              guardian_name: guardian || null,
              isValid: Boolean(name && normPhone && normPhone.length >= 10),
            };
          });

          setParsedRows(mapped);
        } catch (err) {
          setError("Failed to parse Excel file: " + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } catch (err) {
      setError("Unable to load spreadsheet parser: " + err.message);
    }
  }

  async function handleImport() {
    if (!targetBatchId) {
      setError("Please select a target batch.");
      return;
    }

    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setError("No valid student rows found to import.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: targetBatchId,
          students: validRows,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to import students");
        setLoading(false);
        return;
      }

      onImportSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || "An error occurred during import");
    } finally {
      setLoading(false);
    }
  }

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.length - validCount;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-stamp" />
            <h2 id="excel-import-title" className="font-semibold text-sm text-ink">
              Import Student Roster (.xlsx)
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Excel import modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label htmlFor="excel-target-batch" className="block text-xs font-semibold text-ink mb-1">
              Destination Batch *
            </label>
            <select
              id="excel-target-batch"
              value={targetBatchId}
              onChange={(e) => setTargetBatchId(e.target.value)}
              className="w-full bg-sheet border border-rule rounded-md px-3 min-h-[44px] text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
            >
              <option value="">Select destination batch...</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full border border-dashed border-rule-strong hover:border-stamp rounded-lg p-6 text-center cursor-pointer transition-colors bg-paper hover:bg-well/60"
          >
            <UploadCloud className="w-7 h-7 text-stamp mx-auto mb-2" />
            <p className="text-xs font-semibold text-ink">
              {fileName ? fileName : "Choose an .xlsx or .xls spreadsheet"}
            </p>
            <p className="text-[11px] text-ink-muted mt-1">
              Accepted columns: <code className="font-mono">Name</code>,{" "}
              <code className="font-mono">Phone</code>, <code className="font-mono">Roll</code>,{" "}
              <code className="font-mono">Guardian</code>
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </button>

          {error && (
            <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-md text-xs text-terracotta flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-ink tnum">
                  Preview ({parsedRows.length} rows detected)
                </span>
                <div className="flex gap-3 text-[11px] tnum">
                  <span className="text-stamp font-semibold">{validCount} Ready</span>
                  {invalidCount > 0 && (
                    <span className="text-terracotta font-semibold">{invalidCount} Incomplete</span>
                  )}
                </div>
              </div>

              <div className="border border-rule rounded-md overflow-hidden max-h-48 overflow-y-auto text-xs">
                <table className="w-full text-left">
                  <thead className="bg-well text-ink-muted font-semibold sticky top-0 border-b border-rule">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Phone</th>
                      <th className="py-2 px-3">Roll</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {parsedRows.map((r) => (
                      <tr
                        key={r.rowNum}
                        className={r.isValid ? "hover:bg-paper" : "bg-terracotta-soft/40"}
                      >
                        <td className="py-1.5 px-3 text-ink-muted font-mono tnum">{r.rowNum}</td>
                        <td className="py-1.5 px-3 font-medium text-ink">
                          {r.full_name || "-"}
                        </td>
                        <td className="py-1.5 px-3 font-mono text-ink-muted tnum">
                          {r.guardian_phone || "-"}
                        </td>
                        <td className="py-1.5 px-3 text-ink-muted tnum">{r.roll_no || "-"}</td>
                        <td className="py-1.5 px-3 text-right">
                          {r.isValid ? (
                            <span className="text-stamp text-[10px] font-bold uppercase">
                              Ready
                            </span>
                          ) : (
                            <span className="text-terracotta text-[10px] font-bold uppercase">
                              Incomplete
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2.5 p-4 border-t border-rule bg-paper">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] bg-sheet border border-rule text-ink rounded-md text-xs font-semibold hover:bg-well"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={loading || validCount === 0 || !targetBatchId}
            className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white rounded-md text-xs font-semibold tnum"
          >
            {loading ? "Importing Roster..." : `Import ${validCount} Students`}
          </button>
        </div>
      </div>
    </div>
  );
}
