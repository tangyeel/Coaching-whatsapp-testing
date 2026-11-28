"use client";
import { useState, useEffect } from "react";
import { MessageSquare, X, Tag, Undo } from "lucide-react";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function TemplateEditorModal({ isOpen, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [selectedKey, setSelectedKey] = useState("attendance_absent");
  const [editedBody, setEditedBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadTemplates();
    }
  }, [isOpen]);

  async function loadTemplates() {
    setLoading(true);
    try {
      const res = await fetch("/api/whatsapp/templates/custom");
      const json = await res.json();
      if (json.success && json.templates) {
        setTemplates(json.templates);
        const current =
          json.templates.find((t) => t.key === selectedKey) || json.templates[0];
        if (current) {
          setSelectedKey(current.key);
          setEditedBody(current.currentBody);
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  }

  function handleSelectTemplate(key) {
    setSelectedKey(key);
    const tmpl = templates.find((t) => t.key === key);
    if (tmpl) {
      setEditedBody(tmpl.currentBody);
    }
  }

  function insertVariable(varName) {
    setEditedBody((prev) => `${prev} {{${varName}}}`);
  }

  function handleResetToDefault() {
    const tmpl = templates.find((t) => t.key === selectedKey);
    if (tmpl) {
      setEditedBody(tmpl.defaultBody);
      toast.info("Reset to default phrasing. Click Save to persist.");
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/whatsapp/templates/custom", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: selectedKey,
          body: editedBody,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save template");
      }

      toast.success("Template customization saved.");
      setTemplates((prev) =>
        prev.map((t) =>
          t.key === selectedKey ? { ...t, currentBody: editedBody, isCustomized: true } : t
        )
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  useDialogKeys(isOpen, onClose);

  if (!isOpen) return null;

  const currentTemplate = templates.find((t) => t.key === selectedKey);

  let previewText = editedBody;
  const sampleMap = {
    student_name: "Rahul Sharma",
    date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    batch_name: "Class 10 Physics",
    institute_name: "Sample Academy",
    subject: "Mathematics",
    marks: "48",
    total: "50",
    percentage: "96",
    amount: "3,499",
    due_date: "15 Dec 2026",
    payment_date: "10 Nov 2026",
    receipt_no: "REC-2026-8812",
    message: "Parent-teacher review session scheduled this Saturday at 11:00 AM.",
  };

  for (const [k, v] of Object.entries(sampleMap)) {
    previewText = previewText.replace(new RegExp(`{{\\s*${k}\\s*}}`, "g"), v);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Customize WhatsApp Phrasing"
    >
      <div className="panel-strong w-full max-w-4xl overflow-hidden shadow-sheet-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule bg-paper shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-stamp-soft text-stamp-ink flex items-center justify-center border border-stamp/20">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Customize Parent Message Phrasing
              </h3>
              <p className="text-xs text-ink-muted">
                Edit automated WhatsApp Utility text with dynamic student fields
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close template editor"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center space-y-2 text-xs text-ink-muted">
            Loading institute message templates...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6 overflow-y-auto flex-1">
            <div className="md:col-span-4 space-y-2 md:border-r md:border-rule md:pr-5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                Template Category
              </span>
              <div className="space-y-1.5">
                {templates.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => handleSelectTemplate(t.key)}
                    className={`w-full text-left px-3 min-h-[42px] rounded-md  text-xs font-semibold flex items-center justify-between border ${
                      selectedKey === t.key
                        ? "bg-stamp text-white border-stamp"
                        : "bg-paper hover:bg-well text-ink border-rule"
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.isCustomized && (
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded-md font-mono uppercase ${
                          selectedKey === t.key
                            ? "bg-white/20 text-white"
                            : "bg-stamp-soft text-stamp-ink"
                        }`}
                      >
                        Custom
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-8 space-y-4">
              {currentTemplate && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-ink">{currentTemplate.label}</h4>
                      <p className="text-[11px] text-ink-muted">
                        Key:{" "}
                        <span className="font-mono text-stamp-ink">{currentTemplate.key}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetToDefault}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink underline"
                    >
                      <Undo className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                      Insert Field Placeholder
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentTemplate.variables.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVariable(v)}
                          className="px-2.5 min-h-[32px] rounded bg-paper hover:bg-well text-ink text-xs font-mono border border-rule flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3 text-stamp-ink" />
                          <span>{`{{${v}}}`}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      Template Text
                    </label>
                    <textarea
                      rows={4}
                      value={editedBody}
                      onChange={(e) => setEditedBody(e.target.value)}
                      className="w-full panel p-3 text-sm font-mono text-ink focus:outline-none focus:border-stamp resize-none leading-relaxed"
                    />
                  </div>

                  <div className="p-4 bg-paper border border-rule rounded-md space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-stamp-ink font-semibold">
                      Sample Simulation Preview
                    </div>
                    <div className="bg-sheet border border-rule border-l-[3px] border-l-stamp rounded p-3 text-xs text-ink leading-relaxed">
                      {previewText}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-rule bg-paper shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[42px] text-xs font-semibold text-ink-muted hover:text-ink rounded-md border border-rule bg-sheet"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="px-5 min-h-[42px] bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white font-semibold text-xs rounded-md"
          >
            {saving ? "Saving..." : "Save Custom Phrasing"}
          </button>
        </div>
      </div>
    </div>
  );
}
