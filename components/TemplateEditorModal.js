"use client";
import { useState, useEffect, useCallback } from "react";
import { MessageSquare, X, Tag, Undo } from "lucide-react";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";

export default function TemplateEditorModal({ isOpen, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [selectedKey, setSelectedKey] = useState("attendance_absent");
  const [editedBody, setEditedBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/whatsapp/templates/custom");
      const json = await res.json().catch(() => ({}));
      if (json.success && json.templates) {
        setTemplates(json.templates);
        setSelectedKey((prevKey) => {
          const current =
            json.templates.find((t) => t.key === prevKey) || json.templates[0];
          if (current) {
            setEditedBody(current.currentBody);
            return current.key;
          }
          return prevKey;
        });
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadTemplates();
    }
  }, [isOpen, loadTemplates]);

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
      className="fixed inset-0 z-50 bg-deep/80 flex items-center justify-center p-4 modal-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Customize WhatsApp Phrasing"
    >
      <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-4xl overflow-hidden shadow-modal max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-light/10 bg-deep shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-accent-soft text-light flex items-center justify-center border border-accent/20">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-light">
                Customize Parent Message Phrasing
              </h3>
              <p className="text-xs text-light-muted">
                Edit automated WhatsApp Utility text with dynamic student fields
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close template editor"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center space-y-2 text-xs text-light-muted">
            Loading institute message templates...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6 overflow-y-auto flex-1">
            <div className="md:col-span-4 space-y-2 md:border-r md:border-light/10 md:pr-5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                Template Category
              </span>
              <div className="space-y-1.5">
                {templates.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => handleSelectTemplate(t.key)}
                    className={`w-full text-left px-3 min-h-[44px] rounded-md  text-xs font-semibold flex items-center justify-between border ${
                      selectedKey === t.key
                        ? "bg-accent text-deep border-accent"
                        : "bg-deep hover:bg-surface-2 text-light border-light/10"
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.isCustomized && (
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded-md tnum uppercase ${
                          selectedKey === t.key
                            ? "bg-deep text-light"
                            : "bg-accent-soft text-light"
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
                      <h4 className="text-sm font-semibold text-light">{currentTemplate.label}</h4>
                      <p className="text-[11px] text-light-muted">
                        Key:{" "}
                        <span className="tnum text-light">{currentTemplate.key}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetToDefault}
                      className="inline-flex items-center gap-1 text-xs font-medium text-light-muted hover:text-light underline"
                    >
                      <Undo className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-light-muted block">
                      Insert Field Placeholder
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentTemplate.variables.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVariable(v)}
                          className="px-2.5 min-h-[44px] rounded bg-deep hover:bg-surface-2 text-light text-xs tnum border border-light/10 flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3 text-light" />
                          <span>{`{{${v}}}`}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-light mb-1">
                      Template Text
                    </label>
                    <textarea
                      rows={4}
                      value={editedBody}
                      onChange={(e) => setEditedBody(e.target.value)}
                      className="w-full panel p-3 text-sm tnum text-light focus:outline-none focus:border-accent resize-none leading-relaxed"
                    />
                  </div>

                  <div className="p-4 bg-deep border border-light/10 rounded-md space-y-1.5">
                    <div className="text-[11px] tnum uppercase tracking-wider text-light font-semibold">
                      Sample Simulation Preview
                    </div>
                    <div className="bg-surface-1 border border-light/10 border-l-[3px] border-l-accent rounded p-3 text-xs text-light leading-relaxed">
                      {previewText}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-light/10 bg-deep shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[44px] text-xs font-semibold text-light-muted hover:text-light rounded-md border border-light/10 bg-surface-1"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="px-5 min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep font-semibold text-xs rounded-md"
          >
            {saving ? "Saving..." : "Save Custom Phrasing"}
          </button>
        </div>
      </div>
    </div>
  );
}
