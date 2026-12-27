"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, MessageCircle, Printer, QrCode, X } from "lucide-react";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";
import { qrToSvgData } from "@/lib/qrSvg.mjs";
import { BRAND_FACTS } from "@/lib/content";

const PARENT_COMMANDS = [
  {
    keyword: "FEES",
    desc: "Check pending balance, invoice number, and due date.",
  },
  {
    keyword: "ATTENDANCE",
    desc: "View this month's present and absent day count.",
  },
  {
    keyword: "PAID",
    desc: "See recent fee payments and receipt numbers.",
  },
  {
    keyword: "REPORT",
    desc: "Get latest test marks and report card link.",
  },
  {
    keyword: "STOP",
    desc: "Pause automated WhatsApp alerts anytime.",
  },
  {
    keyword: "START",
    desc: "Resume automated WhatsApp alerts anytime.",
  },
];

export default function ReceptionPostersModal({
  isOpen,
  onClose,
  institute,
  initialTab = "qr",
}) {
  const [tab, setTab] = useState(initialTab);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) setTab(initialTab || "qr");
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.setAttribute("data-print-modal", "true");
    return () => {
      document.body.removeAttribute("data-print-modal");
    };
  }, [isOpen]);

  useDialogKeys(isOpen, onClose);

  const admitUrl = useMemo(() => {
    if (!institute?.slug) return "";
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}/admit/${institute.slug}`;
    }
    return `https://${BRAND_FACTS.plannedDomain}/admit/${institute.slug}`;
  }, [institute?.slug]);

  const qrSvg = useMemo(() => {
    if (!admitUrl) return null;
    try {
      return qrToSvgData(admitUrl, 4);
    } catch {
      return null;
    }
  }, [admitUrl]);

  if (!isOpen || !institute || typeof document === "undefined") return null;

  const accentColor = /^#[0-9a-fA-F]{6}$/.test(institute.banner_color || "")
    ? institute.banner_color
    : "#0b0f0f";

  async function handleCopyLink() {
    if (!admitUrl) return;
    try {
      await navigator.clipboard.writeText(admitUrl);
      setCopied(true);
      toast.success("Admission link copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy link");
    }
  }

  function handlePrint() {
    window.print();
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reception-posters-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/85 p-4 modal-fade print-wrapper sm:items-center"
    >
      <div className="my-auto w-full max-w-3xl overflow-hidden rounded-[12px] border border-light/15 bg-surface-1 shadow-modal print-keep">
        {/* Toolbar (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-light/10 bg-deep px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="reception-posters-title" className="text-sm font-extrabold text-light">
              Printable Desk &amp; Notice-Board Posters
            </h2>
            <p className="text-xs text-light-muted truncate">
              A4 ready posters branded for {institute.name}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === "qr" && admitUrl && (
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/20 bg-surface-1 px-3 text-xs font-semibold text-light hover:bg-surface-2"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Copied" : "Copy Link"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-light px-4 text-xs font-bold text-deep hover:bg-light/90"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print A4 Poster</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close posters modal"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Poster Tab Switcher (hidden when printing) */}
        <div className="no-print flex gap-2 border-b border-light/10 bg-surface-1 px-5 py-3">
          <button
            type="button"
            onClick={() => setTab("qr")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-4 text-xs font-semibold ${
              tab === "qr"
                ? "border-accent/40 bg-accent-soft text-light"
                : "border-light/15 bg-deep text-light-muted hover:text-light"
            }`}
          >
            <QrCode className="h-4 w-4" />
            <span>Reception Admission QR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("guide")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-4 text-xs font-semibold ${
              tab === "guide"
                ? "border-accent/40 bg-accent-soft text-light"
                : "border-light/15 bg-deep text-light-muted hover:text-light"
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            <span>Parent WhatsApp Guide</span>
          </button>
        </div>

        {/* Printable A4 Sheet */}
        <div className="max-h-[76vh] overflow-y-auto bg-deep/60 p-4 sm:p-6">
          <div
            className="printable-area sheet-scope mx-auto max-w-[640px] overflow-hidden rounded-[8px] border border-black/15 bg-white text-[#0B0F0F] shadow-modal"
            style={{ "--sheet-accent": accentColor }}
          >
            <div className="h-2.5 w-full" style={{ backgroundColor: accentColor }} />

            <div className="p-8 sm:p-10">
              {/* Brand Header */}
              <div className="flex items-center justify-between gap-4 border-b border-black/10 pb-6">
                <div className="flex items-center gap-3.5 min-w-0">
                  {institute.logo_url ? (
                    <img
                      src={institute.logo_url}
                      alt={`${institute.name || "Institute"} logo`}
                      className="h-14 w-auto max-w-[96px] shrink-0 rounded border border-black/10 bg-white object-contain p-1"
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md text-xl font-extrabold text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      {(institute.name || "I").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-xl font-extrabold tracking-[-0.02em] text-[#0B0F0F]">
                      {institute.name}
                    </h3>
                    {institute.contact_phone && (
                      <p className="tnum text-xs font-medium text-[#4B5350]">
                        Office: {institute.contact_phone}
                      </p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-black/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#4B5350]">
                  {tab === "qr" ? "Admission Desk" : "Notice Board"}
                </span>
              </div>

              {tab === "qr" ? (
                <div className="py-8 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4B5350]">
                    Quick Online Admission
                  </p>
                  <h4 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] text-[#0B0F0F] sm:text-4xl">
                    Scan to Fill Admission Form
                  </h4>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4B5350]">
                    Skip the paper form. Point your phone camera at the QR code below to submit
                    student and parent contact details in under 60 seconds.
                  </p>

                  <div className="mx-auto my-8 inline-flex items-center justify-center rounded-xl border-2 border-[#0B0F0F] bg-white p-5">
                    {qrSvg ? (
                      <svg
                        viewBox={qrSvg.viewBox}
                        className="h-56 w-56 sm:h-64 sm:w-64"
                        role="img"
                        aria-label={`QR code for ${admitUrl}`}
                        shapeRendering="crispEdges"
                      >
                        <rect width={qrSvg.totalSize} height={qrSvg.totalSize} fill="#FFFFFF" />
                        <path d={qrSvg.pathD} fill="#0B0F0F" />
                      </svg>
                    ) : (
                      <div className="flex h-56 w-56 items-center justify-center text-xs text-[#68706C]">
                        Set an institute slug to generate QR.
                      </div>
                    )}
                  </div>

                  <div className="mx-auto grid max-w-lg grid-cols-1 gap-3 text-left sm:grid-cols-3">
                    {[
                      { step: "1", text: "Open your phone camera" },
                      { step: "2", text: "Scan this QR code" },
                      { step: "3", text: "Submit student details" },
                    ].map((s) => (
                      <div
                        key={s.step}
                        className="rounded-lg border border-black/10 bg-[#F6F7F5] p-3"
                      >
                        <span
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold text-white"
                          style={{ backgroundColor: accentColor }}
                        >
                          {s.step}
                        </span>
                        <p className="mt-2 text-xs font-semibold text-[#0B0F0F]">{s.text}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-7 rounded-md border border-dashed border-black/20 bg-[#F6F7F5] px-4 py-2.5 text-xs text-[#4B5350]">
                    Or open directly:{" "}
                    <strong className="tnum break-all text-[#0B0F0F]">{admitUrl}</strong>
                  </div>
                </div>
              ) : (
                <div className="py-7">
                  <div className="text-center">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4B5350]">
                      Parent WhatsApp Guide
                    </p>
                    <h4 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[#0B0F0F] sm:text-3xl">
                      Attendance, Fees &amp; Marks on WhatsApp
                    </h4>
                    <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4B5350]">
                      No app to download. Reply with any keyword below on our WhatsApp updates
                      chat to get instant information 24x7.
                    </p>
                  </div>

                  <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {PARENT_COMMANDS.map((cmd) => (
                      <div
                        key={cmd.keyword}
                        className="rounded-lg border border-black/12 bg-[#F6F7F5] p-4"
                      >
                        <span
                          className="inline-block rounded px-2.5 py-1 text-xs font-extrabold tracking-wider text-white"
                          style={{ backgroundColor: accentColor }}
                        >
                          {cmd.keyword}
                        </span>
                        <p className="mt-2 text-xs leading-relaxed text-[#2D3432]">{cmd.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 rounded-lg border border-black/10 bg-white p-4 text-center text-xs leading-relaxed text-[#4B5350]">
                    Updates are sent to the registered guardian mobile number submitted at
                    admission. Need to update your phone number? Please inform the institute office.
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4 text-[11px] text-[#68706C]">
                <span>{institute.address || institute.name}</span>
                <span>Powered by {BRAND_FACTS.name}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
