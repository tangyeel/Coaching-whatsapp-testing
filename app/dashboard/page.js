"use client";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import OnboardingChecklist from "@/components/OnboardingChecklist";
import UsageBanners from "@/components/UsageBanners";
import FirstRunSetup from "@/components/FirstRunSetup";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import PortalShell from "@/components/portal/PortalShell";
import LedgerStrip from "@/components/portal/LedgerStrip";
import PageHeader from "@/components/ui/PageHeader";
import SearchExpand from "@/components/ui/SearchExpand";
import OriginMenu from "@/components/ui/OriginMenu";
import ToggleSquash from "@/components/ui/ToggleSquash";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

const InvoiceReceiptModal = dynamic(() => import("@/components/InvoiceReceiptModal"), { ssr: false });
const TransferStudentModal = dynamic(() => import("@/components/TransferStudentModal"), { ssr: false });
const ExcelStudentImportModal = dynamic(() => import("@/components/ExcelStudentImportModal"), { ssr: false });
const StudentProfileModal = dynamic(() => import("@/components/StudentProfileModal"), { ssr: false });
const StudentBatchesModal = dynamic(() => import("@/components/students/StudentBatchesModal"), { ssr: false });
const TemplateEditorModal = dynamic(() => import("@/components/TemplateEditorModal"), { ssr: false });
const PlanUpgradeModal = dynamic(() => import("@/components/PlanUpgradeModal"), { ssr: false });
const AttendanceAnalyticsView = dynamic(() => import("@/components/charts/AttendanceAnalyticsView"), { ssr: false });
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";
import TablePager from "@/components/ui/TablePager";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import { formatCurrency, formatDate, getContrastInk } from "@/lib/utils";
import { resolveEffectiveLimit, getEffectiveUsedForCurrentMonth } from "@/lib/quota.mjs";
import FeePackagesPanel from "@/components/fees/FeePackagesPanel";
import BatchMembersModal from "@/components/batches/BatchMembersModal";
import RolloverPlanModal from "@/components/batches/RolloverPlanModal";
import { PACKAGE_PERIOD_SHORT_LABELS, gstPreviewFromRupees } from "@/lib/feePackages.mjs";
import { PAYMENT_MODE_OPTIONS, formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { INPUT_CLASS, SELECT_CLASS } from "@/lib/uiClasses.mjs";
import { computeTrialState } from "@/lib/trial.mjs";
import { currentAcademicYear, nextAcademicYear } from "@/lib/academicYear.mjs";
import {
  Users, Layers, Receipt, Settings, Plus, Search,
  ArrowRightLeft, FileText, CheckCircle2, AlertCircle,
  IndianRupee, Send, ShieldAlert, School, CreditCard,
  UserPlus, UserCheck, MessageSquare, UploadCloud, X,
  Archive, RotateCcw, AlertTriangle, KeyRound, Sparkles, Sliders,
  Palette, Image as ImageIcon, Lock, ArrowUpDown,
  ArrowUp, ArrowDown, ChevronLeft, ChevronRight, FileSpreadsheet,
  Filter, Calendar, RefreshCw, Download, TrendingUp, Copy, Check, Link2, MessageCircle, MoreHorizontal
} from "lucide-react";

const EMPTY_NEW_STUDENT = {
  batch_ids: [],
  fee_package_id: "",
  batch_id: "",
  full_name: "",
  roll_no: "",
  guardian_phone: "",
  guardian_name: "",
  monthly_fee: "",
  allow_duplicate: false,
};

function feeDeliveryStatus(invoice) {
  if (invoice.status === "paid") {
    return { label: "Settled", tone: "text-light-muted" };
  }
  if (invoice.status === "cancelled") {
    return { label: "Cancelled", tone: "text-light-subtle" };
  }
  if (invoice.overdue_nudge_sent_at) {
    return { label: "Nudge sent", tone: "text-light" };
  }
  if (invoice.notice_sent_at) {
    return { label: "Notice sent", tone: "text-light" };
  }
  return { label: "Notice pending", tone: "text-light-muted" };
}

function triggerDownload(url) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function InstituteAdminDashboard() {
  const router = useRouter();
  const studentSearchInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [institute, setInstitute] = useState(null);
  const [loading, setLoading] = useState(true);

  // Tabs: "overview" | "batches" | "students" | "teachers" | "fees" | "analytics" | "messages" | "settings"
  const [activeTab, setActiveTab] = useState("overview");

  // Domain Data
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [messageJobs, setMessageJobs] = useState([]);
  const [searchStudentInput, setSearchStudentInput] = useState("");
  const [searchStudent, setSearchStudent] = useState("");
  const [filterBatchId, setFilterBatchId] = useState("");
  const [rosterTotal, setRosterTotal] = useState(0);
  const [unassignedTotal, setUnassignedTotal] = useState(0);
  const [studentFilterTotal, setStudentFilterTotal] = useState(0);
  const [studentOptions, setStudentOptions] = useState([]);
  const [recentImports, setRecentImports] = useState([]);
  const [revertingImportId, setRevertingImportId] = useState(null);
  const [restoringChecklist, setRestoringChecklist] = useState(false);
  const [reverifyingWhatsApp, setReverifyingWhatsApp] = useState(false);
  const [rolloverPreview, setRolloverPreview] = useState(null);
  const [loadingRolloverPreview, setLoadingRolloverPreview] = useState(false);

  // Copy Admission Link Feedback
  const [copiedAdmitLink, setCopiedAdmitLink] = useState(false);

  // Student Table Pagination & Sort States
  const STUDENTS_PER_PAGE = 25;
  const [studentPage, setStudentPage] = useState(1);
  const [studentSortField, setStudentSortField] = useState("full_name"); // "full_name" | "roll_no" | "batch"
  const [studentSortDir, setStudentSortDir] = useState("asc"); // "asc" | "desc"

  // Fee Tab Sticky Filter States
  const [feeFilterBatchId, setFeeFilterBatchId] = useState("");
  const [feeFilterStatus, setFeeFilterStatus] = useState(""); // "" | "overdue" | "unpaid" | "partial" | "paid" | "cancelled"

  // Bulk Invoice by Batch State
  const [showBulkInvoiceModal, setShowBulkInvoiceModal] = useState(false);
  const [bulkInvoice, setBulkInvoice] = useState({
    batch_id: "",
    package_id: "",
    title: "Monthly Tuition Fee",
    amount_due: "",
    due_date: new Date().toISOString().split("T")[0],
  });
  const [creatingBulkInvoice, setCreatingBulkInvoice] = useState(false);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [previewingBulk, setPreviewingBulk] = useState(false);

  // Archive & Soft Delete States
  const [showArchivedStudents, setShowArchivedStudents] = useState(false);
  const [showArchivedBatches, setShowArchivedBatches] = useState(false);
  const [archiveModalStudent, setArchiveModalStudent] = useState(null);
  const [archiveModalBatch, setArchiveModalBatch] = useState(null);

  // Modals & Sub-actions
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [selectedStudentForTransfer, setSelectedStudentForTransfer] = useState(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [modalDocData, setModalDocData] = useState(null);
  const [modalDocType, setModalDocType] = useState("receipt");
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [selectedStudentForProfile, setSelectedStudentForProfile] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [cancellingInvoiceId, setCancellingInvoiceId] = useState(null);
  const [reversingPaymentId, setReversingPaymentId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [confirmInput, setConfirmInput] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [recentPayments, setRecentPayments] = useState([]);
  const [paymentsTotal, setPaymentsTotal] = useState(0);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [togglingTeacherId, setTogglingTeacherId] = useState(null);
  const [retryingJobId, setRetryingJobId] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [editInvoice, setEditInvoice] = useState(null);
  const [editInvoiceForm, setEditInvoiceForm] = useState({ title: "", amount_due: "", due_date: "" });
  const [savingInvoiceEdit, setSavingInvoiceEdit] = useState(false);

  // Fee packages: a saved price list shared by invoices and enrollment
  const [feePackages, setFeePackages] = useState([]);
  const [packageForm, setPackageForm] = useState({ name: "", amount: "", period: "monthly" });
  const [savingPackage, setSavingPackage] = useState(false);
  const [packageError, setPackageError] = useState("");

  // Batch roster editor (add or remove a student from one batch)
  const [batchMembersModal, setBatchMembersModal] = useState(null);
  const [batchMemberRows, setBatchMemberRows] = useState([]);
  const [batchMemberSearch, setBatchMemberSearch] = useState("");
  const [batchMemberLoading, setBatchMemberLoading] = useState(false);
  const [batchMemberToAdd, setBatchMemberToAdd] = useState("");

  // Rollover plan: renamed batches and the students continuing
  const [rolloverPlan, setRolloverPlan] = useState([]);
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [changingPassword, setChangingPassword] = useState(false);

  // New Batch State
  const [showNewBatchModal, setShowNewBatchModal] = useState(false);
  const [newBatchName, setNewBatchName] = useState("");
  const [newBatchYear, setNewBatchYear] = useState(() => currentAcademicYear());

  // Academic-year rollover
  const [showRolloverModal, setShowRolloverModal] = useState(false);
  const [rolloverYear, setRolloverYear] = useState("");
  const [rolloverMoveStudents, setRolloverMoveStudents] = useState(true);
  const [rolloverArchivePrevious, setRolloverArchivePrevious] = useState(true);
  const [rolloverDeactivateLeavers, setRolloverDeactivateLeavers] = useState(false);
  const [rollingOver, setRollingOver] = useState(false);
  const [rolloverError, setRolloverError] = useState("");

  // New Student State
  const [showNewStudentModal, setShowNewStudentModal] = useState(false);
  const [newStudent, setNewStudent] = useState(EMPTY_NEW_STUDENT);
  const [guardianLookup, setGuardianLookup] = useState(null);
  const [studentDuplicate, setStudentDuplicate] = useState(null);
  const [creatingStudent, setCreatingStudent] = useState(false);

  // Batch membership editor for one student, so a batch can be removed from the
  // student side as well as the roster side.
  const [studentBatchesFor, setStudentBatchesFor] = useState(null);
  const [studentBatchSelection, setStudentBatchSelection] = useState([]);
  const [savingStudentBatches, setSavingStudentBatches] = useState(false);
  const [studentBatchesError, setStudentBatchesError] = useState("");

  // New Teacher State
  const [showNewTeacherModal, setShowNewTeacherModal] = useState(false);
  const [newTeacher, setNewTeacher] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    batch_ids: [],
  });
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [assigningTeacher, setAssigningTeacher] = useState(false);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const logoObjectUrlRef = useRef(null);

  // Assign Teacher to Batch State
  const [showAssignTeacherModal, setShowAssignTeacherModal] = useState(false);
  const [selectedBatchForAssign, setSelectedBatchForAssign] = useState(null);
  const [selectedTeacherIdToAssign, setSelectedTeacherIdToAssign] = useState("");

  // New Invoice State
  const [showNewInvoiceModal, setShowNewInvoiceModal] = useState(false);
  const [newInvoice, setNewInvoice] = useState({
    student_id: "",
    package_id: "",
    title: "Tuition Fee",
    amount_due: "",
    due_date: new Date().toISOString().split("T")[0],
  });

  // Record Payment State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    payment_mode: "cash",
    reference_no: "",
    notes: "",
    send_whatsapp: true,
  });
  const [sendingReceiptId, setSendingReceiptId] = useState(null);

  // Custom Message Template State
  const [showTemplateEditorModal, setShowTemplateEditorModal] = useState(false);

  // Plan Upgrade State
  const [showPlanUpgradeModal, setShowPlanUpgradeModal] = useState(false);

  // Settings State: Basic Info
  const [settingsForm, setSettingsForm] = useState({
    name: "",
    contact_phone: "",
    address: "",
    invoice_prefix: "INV",
    receipt_prefix: "REC",
    gstin: "",
    gst_rate_percent: 18,
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Settings State: Branding & Logo
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [bannerColor, setBannerColor] = useState("#21CF44");
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [brandingSuccess, setBrandingSuccess] = useState("");

  // Settings State: Fee Autopilot
  const [feeAutopilot, setFeeAutopilot] = useState(false);
  const [isUpdatingAutopilot, setIsUpdatingAutopilot] = useState(false);

  // Settings State: Test WhatsApp Connection
  const [testPhone, setTestPhone] = useState("");
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Settings State: WhatsApp Message Templates Status
  const [waTemplates, setWaTemplates] = useState([]);
  const [loadingWaTemplates, setLoadingWaTemplates] = useState(false);
  const [waTemplatesFetched, setWaTemplatesFetched] = useState(false);
  const [generatingTeacherLinkId, setGeneratingTeacherLinkId] = useState(null);

  const refreshProfileQuota = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/profile");
      if (!res.ok) return;
      const data = await res.json();
      if (data.institute) {
        setInstitute(data.institute);
      }
    } catch {
      // Ignore background refresh errors
    }
  }, []);

  useEffect(() => {
    let lastRefreshAt = 0;
    function handleVisibilityOrFocus() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastRefreshAt < 10000) return;
      lastRefreshAt = now;
      refreshProfileQuota();
    }
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [refreshProfileQuota]);

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/login"); return; }

      const res = await fetch("/api/auth/profile", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) { router.replace("/login"); return; }

      const data = await res.json();
      if (data.role === "teacher") { router.replace("/teacher"); return; }
      if (data.role === "global_admin") { router.replace("/admin"); return; }

      setProfile(data.profile);
      setInstitute(data.institute);
      if (data.institute) {
        setSettingsForm({
          name: data.institute.name || "",
          contact_phone: data.institute.contact_phone || "",
          address: data.institute.address || "",
          invoice_prefix: data.institute.invoice_prefix || "INV",
          receipt_prefix: data.institute.receipt_prefix || "REC",
          gstin: data.institute.gstin || "",
          gst_rate_percent: data.institute.gst_rate_percent ?? 18,
        });
        setBannerColor(data.institute.banner_color || "#21CF44");
        setLogoPreview(data.institute.logo_url || null);
        setFeeAutopilot(Boolean(data.institute.fee_reminder_autopilot));
        setTestPhone(data.institute.contact_phone || "");
      }
      setLoading(false);

      fetchBatches(false);
      fetchStudentStats();
      loadRecentImports();
      fetchTeachers();
      fetchInvoices();
      fetchMessageJobs();
      fetchFeePackages();
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const [shortcutHint, setShortcutHint] = useState("Ctrl+K");

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "";
      if (/mac|iphone|ipad|ipod/i.test(platform)) {
        setShortcutHint("⌘K");
      }
    }
  }, []);

  const hasInlineModalOpen = Boolean(
    archiveModalStudent ||
    archiveModalBatch ||
    showNewBatchModal ||
    showNewStudentModal ||
    showNewTeacherModal ||
    showAssignTeacherModal ||
    showNewInvoiceModal ||
    showPaymentModal ||
    showBulkInvoiceModal ||
    showRolloverModal ||
    editInvoice ||
    batchMembersModal ||
    studentBatchesFor
  );

  const isAnyModalOpen = Boolean(
    hasInlineModalOpen ||
    showExcelImportModal ||
    transferModalOpen ||
    receiptModalOpen ||
    profileModalOpen ||
    showTemplateEditorModal ||
    showPlanUpgradeModal ||
    Boolean(confirmDialog)
  );

  // Focus inline student search input helper
  function focusStudentSearch() {
    setActiveTab("students");
    setTimeout(() => {
      studentSearchInputRef.current?.focus();
      studentSearchInputRef.current?.select();
    }, 40);
  }

  // Escape key dismissal for open inline modals
  useEffect(() => {
    if (!hasInlineModalOpen) return;
    function handleEscape(e) {
      if (e.key !== "Escape") return;
      setArchiveModalStudent(null);
      setArchiveModalBatch(null);
      setShowNewBatchModal(false);
      setShowNewStudentModal(false);
      setShowNewTeacherModal(false);
      setShowAssignTeacherModal(false);
      setShowNewInvoiceModal(false);
      setShowPaymentModal(false);
      setShowBulkInvoiceModal(false);
      setShowRolloverModal(false);
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [hasInlineModalOpen]);

  async function fetchBatches(includeArchived = showArchivedBatches) {
    try {
      const res = await fetch(`/api/batches?include_archived=${includeArchived}`);
      const json = await res.json();
      if (json.data) setBatches(json.data);
    } catch (err) { console.error(err); }
  }

  async function fetchStudents() {
    try {
      const params = new URLSearchParams({
        include_archived: String(showArchivedStudents),
        page: String(studentPage),
        page_size: String(STUDENTS_PER_PAGE),
        sort: studentSortField,
        dir: studentSortDir,
      });
      if (searchStudent.trim()) params.set("q", searchStudent.trim());
      if (filterBatchId) params.set("batch_id", filterBatchId);
      const res = await fetch(`/api/students?${params.toString()}`);
      const json = await res.json();
      if (json.data) {
        const total = json.total ?? json.data.length;
        setStudentFilterTotal(total);
        // Archiving the last row of a page should not leave an empty page behind.
        if (json.data.length === 0 && total > 0 && studentPage > 1) {
          setStudentPage(Math.max(1, Math.ceil(total / STUDENTS_PER_PAGE)));
          return;
        }
        setStudents(json.data);
      }
    } catch (err) { console.error(err); }
  }

  async function fetchStudentStats() {
    try {
      const [totalRes, unassignedRes] = await Promise.all([
        fetch("/api/students?count_only=1"),
        fetch("/api/students?count_only=1&unassigned=1"),
      ]);
      const [totalJson, unassignedJson] = await Promise.all([
        totalRes.json(),
        unassignedRes.json(),
      ]);
      if (typeof totalJson.count === "number") setRosterTotal(totalJson.count);
      if (typeof unassignedJson.count === "number") setUnassignedTotal(unassignedJson.count);
    } catch (err) { console.error(err); }
  }

  async function loadStudentOptions() {
    if (studentOptions.length > 0) return;
    try {
      const res = await fetch("/api/students");
      const json = await res.json();
      if (json.data) setStudentOptions(json.data);
    } catch (err) { console.error(err); }
  }

  function openNewInvoiceModal() {
    setShowNewInvoiceModal(true);
    loadStudentOptions();
  }

  function openBulkInvoiceModal() {
    setShowBulkInvoiceModal(true);
    loadStudentOptions();
  }

  async function loadRecentImports() {
    try {
      const res = await fetch("/api/students/imports");
      const json = await res.json();
      if (json.data) setRecentImports(json.data);
    } catch (err) { console.error(err); }
  }

  async function handleRevertImport(auditId) {
    setRevertingImportId(auditId);
    try {
      const res = await fetch("/api/students/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audit_id: auditId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not revert this import");
        return;
      }
      toast.success(
        json.skipped > 0
          ? `${json.reverted} imported students removed, ${json.skipped} already changed`
          : `${json.reverted} imported students removed`
      );
      setStudentOptions([]);
      loadRecentImports();
      fetchStudents();
      fetchStudentStats();
      fetchBatches(showArchivedBatches);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRevertingImportId(null);
    }
  }

  async function handleRestoreChecklist() {
    setRestoringChecklist(true);
    try {
      const res = await fetch("/api/institutes/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dismissed: false }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not restore the setup checklist");
        return;
      }
      setInstitute(prev => ({ ...prev, onboarding_dismissed_at: null }));
      setActiveTab("overview");
      toast.success("Setup checklist is visible on Overview again");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRestoringChecklist(false);
    }
  }

  async function handleReverifyWhatsApp() {
    setReverifyingWhatsApp(true);
    try {
      const res = await fetch("/api/institutes/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reverify_whatsapp: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not reset WhatsApp verification");
        return;
      }
      setInstitute(prev => ({ ...prev, whatsapp_verified_at: null }));
      setTestResult(null);
      toast.success("Verification cleared. Send a fresh test message to re-verify.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReverifyingWhatsApp(false);
    }
  }

  async function fetchRolloverPreview() {
    const year = rolloverYear.trim();
    if (!year) {
      setRolloverPreview(null);
      return;
    }
    setLoadingRolloverPreview(true);
    try {
      const params = new URLSearchParams({
        next_academic_year: year,
        move_students: String(rolloverMoveStudents),
        archive_previous: String(rolloverArchivePrevious),
      });
      const res = await fetch(`/api/batches/rollover?${params.toString()}`);
      const json = await res.json();
      setRolloverPreview(res.ok && json.success ? json : null);
      setRolloverPlan(
        res.ok && json.success
          ? (json.batches || []).map((batch) => ({
              id: batch.id,
              name: batch.suggested_name || batch.name,
              original_name: batch.name,
              students: (batch.students || []).map((student) => ({ ...student, carry: true })),
            }))
          : []
      );
    } catch {
      setRolloverPreview(null);
      setRolloverPlan([]);
    } finally {
      setLoadingRolloverPreview(false);
    }
  }

  async function fetchFeePackages() {
    try {
      const res = await fetch("/api/fees/packages");
      const json = await res.json();
      if (json.data) setFeePackages(json.data);
    } catch (err) { console.error(err); }
  }

  const gstActive = Boolean(institute?.gstin);
  const gstRate = Number(institute?.gst_rate_percent ?? 18) || 0;

  // Pre-tax fee in, invoice total out. The arithmetic lives in
  // lib/feePackages.mjs so previews and the invoice route cannot disagree.
  function withGst(amountValue) {
    return gstPreviewFromRupees(amountValue, institute);
  }

  async function handleCreatePackage(e) {
    e.preventDefault();
    setPackageError("");
    setSavingPackage(true);
    try {
      const amountPaise = Math.round(Number(packageForm.amount) * 100);
      const res = await fetch("/api/fees/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...packageForm, amount_paise: amountPaise }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPackageError(json.error || "Could not save the package");
        return;
      }
      setPackageForm({ name: "", amount: "", period: "monthly" });
      fetchFeePackages();
      toast.success("Fee package saved");
    } catch (err) {
      setPackageError(err.message);
    } finally {
      setSavingPackage(false);
    }
  }

  async function handleTogglePackage(pkg) {
    try {
      const res = await fetch("/api/fees/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pkg.id, is_active: !pkg.is_active }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not update the package");
        return;
      }
      fetchFeePackages();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function loadBatchMembers(batch, search = "") {
    if (!batch) return;
    setBatchMemberLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/batches/${batch.id}/students?${params.toString()}`);
      const json = await res.json();
      if (json.data) setBatchMemberRows(json.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBatchMemberLoading(false);
    }
  }

  function openBatchMembers(batch) {
    setBatchMembersModal(batch);
    setBatchMemberSearch("");
    setBatchMemberToAdd("");
    setBatchMemberRows([]);
    loadStudentOptions();
    loadBatchMembers(batch);
  }

  async function handleAddBatchMember(e) {
    e.preventDefault();
    if (!batchMembersModal || !batchMemberToAdd) return;
    try {
      const res = await fetch(`/api/batches/${batchMembersModal.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_ids: [batchMemberToAdd] }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not add the student");
        return;
      }
      setBatchMemberToAdd("");
      loadBatchMembers(batchMembersModal, batchMemberSearch);
      fetchBatches(showArchivedBatches);
      fetchStudents();
      fetchStudentStats();
      loadStudentOptions();
      toast.success(json.added > 0 ? "Student added to the batch" : "That student is already on this batch");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleRemoveBatchMember(student) {
    if (!batchMembersModal) return;
    try {
      const res = await fetch(`/api/batches/${batchMembersModal.id}/students?student_id=${student.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not remove the student");
        return;
      }
      loadBatchMembers(batchMembersModal, batchMemberSearch);
      fetchBatches(showArchivedBatches);
      fetchStudents();
      fetchStudentStats();
      loadStudentOptions();
      toast.success(`${student.full_name} removed from this batch`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  function toggleRolloverStudent(batchId, studentId) {
    setRolloverPlan((plan) =>
      plan.map((batch) =>
        batch.id === batchId
          ? {
              ...batch,
              students: batch.students.map((student) =>
                student.id === studentId ? { ...student, carry: !student.carry } : student
              ),
            }
          : batch
      )
    );
  }

  function renameRolloverBatch(batchId, name) {
    setRolloverPlan((plan) =>
      plan.map((batch) => (batch.id === batchId ? { ...batch, name } : batch))
    );
  }

  async function fetchTeachers() {
    try {
      const res = await fetch("/api/teachers");
      const json = await res.json();
      if (json.data) setTeachers(json.data);
    } catch (err) { console.error(err); }
  }

  async function fetchInvoices() {
    try {
      const res = await fetch("/api/fees/invoices");
      const json = await res.json();
      if (json.data) setInvoices(json.data);
    } catch (err) { console.error(err); }
  }

  async function fetchMessageJobs() {
    try {
      const res = await fetch("/api/messages/history");
      const json = await res.json();
      if (json.data) setMessageJobs(json.data);
    } catch (err) { console.error(err); }
  }

  const PAYMENTS_PER_PAGE = 8;

  async function fetchRecentPayments(page = 1) {
    setLoadingPayments(true);
    try {
      const res = await fetch(`/api/fees/payments?page=${page}&page_size=${PAYMENTS_PER_PAGE}`);
      const json = await res.json();
      if (Array.isArray(json.data)) {
        setRecentPayments(json.data);
        setPaymentsTotal(Number(json.total || 0));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPayments(false);
    }
  }

  async function fetchAuditLogs() {
    setLoadingAudit(true);
    try {
      const res = await fetch("/api/admin/audit?limit=25");
      const json = await res.json();
      if (Array.isArray(json.logs)) setAuditLogs(json.logs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAudit(false);
    }
  }

  async function executeCancelInvoice(inv) {
    setCancellingInvoiceId(inv.id);
    try {
      const res = await fetch(`/api/fees/invoices?id=${inv.id}`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.success) {
        fetchInvoices();
        toast.success(json.message || "Invoice cancelled");
      } else {
        toast.error(json.error || "Failed to cancel invoice");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancellingInvoiceId(null);
    }
  }

  function handleCancelInvoice(inv) {
    setConfirmDialog({
      title: `Cancel invoice ${inv.invoice_no}?`,
      description: "It stops counting toward dues and cannot be restored.",
      confirmLabel: "Hold to cancel",
      danger: true,
      holdToConfirm: true,
      onConfirm: () => executeCancelInvoice(inv),
    });
  }

  async function executeReversePayment(payment, reason = "") {
    setReversingPaymentId(payment.id);
    try {
      const res = await fetch("/api/fees/payments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: payment.id, reason }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const nextPage = recentPayments.length <= 1 && paymentsPage > 1 ? paymentsPage - 1 : paymentsPage;
        setPaymentsPage(nextPage);
        fetchInvoices();
        fetchRecentPayments(nextPage);
        toast.success(json.message || "Payment reversed");
      } else {
        toast.error(json.error || "Failed to reverse payment");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReversingPaymentId(null);
    }
  }

  function handleReversePayment(payment) {
    setConfirmInput("");
    setConfirmDialog({
      title: `Reverse receipt ${payment.receipt_no}?`,
      description: `Removes ${formatCurrency(payment.amount)} from recorded receipts and recalculates the invoice balance.`,
      confirmLabel: "Hold to reverse",
      danger: true,
      holdToConfirm: true,
      inputLabel: "Reason (optional)",
      inputPlaceholder: "e.g. Wrong amount entered",
      onConfirm: (reason) => executeReversePayment(payment, reason),
    });
  }

  async function executeToggleTeacherActive(teacher) {
    const nextActive = !teacher.is_active;
    setTogglingTeacherId(teacher.id);
    try {
      const res = await fetch("/api/teachers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher_id: teacher.id, is_active: nextActive }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        fetchTeachers();
        toast.success(json.message || "Staff access updated");
      } else {
        toast.error(json.error || "Failed to update staff access");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTogglingTeacherId(null);
    }
  }

  function handleToggleTeacherActive(teacher) {
    const nextActive = !teacher.is_active;
    setConfirmDialog({
      title: nextActive
        ? `Restore access for ${teacher.full_name}?`
        : `Deactivate ${teacher.full_name}?`,
      description: nextActive
        ? "They will be able to sign back into the faculty portal."
        : "They are signed out and cannot log in until restored.",
      confirmLabel: nextActive ? "Restore access" : "Deactivate",
      danger: !nextActive,
      holdToConfirm: false,
      onConfirm: () => executeToggleTeacherActive(teacher),
    });
  }

  function openEditInvoice(inv) {
    setEditInvoice(inv);
    setEditInvoiceForm({
      title: inv.title || "",
      amount_due: (Number(inv.amount_due || 0) / 100).toString(),
      due_date: inv.due_date || "",
    });
  }

  async function handleUpdateInvoice(e) {
    e.preventDefault();
    if (!editInvoice) return;
    setSavingInvoiceEdit(true);
    try {
      const res = await fetch("/api/fees/invoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editInvoice.id,
          title: editInvoiceForm.title,
          amount_due: editInvoiceForm.amount_due,
          due_date: editInvoiceForm.due_date,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setEditInvoice(null);
        fetchInvoices();
        toast.success(json.message || "Invoice updated");
      } else {
        toast.error(json.error || "Failed to update invoice");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingInvoiceEdit(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      toast.error("The new password and confirmation do not match");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
        toast.success("Password updated. Use it the next time you sign in.");
      } else {
        toast.error(json.error || "Failed to change password");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setChangingPassword(false);
    }
  }

  async function executeRetryJob(job) {
    setRetryingJobId(job.id);
    try {
      const res = await fetch("/api/messages/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: job.id }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        fetchMessageJobs();
        toast.success(json.message || "Failed messages re-sent");
      } else {
        toast.error(json.error || "Retry failed");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRetryingJobId(null);
    }
  }

  function handleRetryJob(job) {
    setConfirmDialog({
      title: "Retry failed messages?",
      description: `Re-send ${job.failed_count} failed message${job.failed_count === 1 ? "" : "s"} from this dispatch on WhatsApp.`,
      confirmLabel: "Retry failed messages",
      danger: false,
      holdToConfirm: false,
      onConfirm: () => executeRetryJob(job),
    });
  }

  function handleCopyAdmitLink() {
    if (!institute?.slug || typeof window === "undefined") return;
    const url = `${window.location.origin}/admit/${institute.slug}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedAdmitLink(true);
      toast.success("Public admission link copied to clipboard");
      setTimeout(() => setCopiedAdmitLink(false), 2500);
    }).catch(() => {
      toast.error("Could not copy link automatically");
    });
  }

  // --- Handlers: Batches & Teachers ---
  async function handleCreateBatch(e) {
    e.preventDefault();
    if (!newBatchName.trim() || creatingBatch) return;
    setCreatingBatch(true);
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBatchName, academic_year: newBatchYear }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setShowNewBatchModal(false);
        setNewBatchName("");
        fetchBatches(showArchivedBatches);
        toast.success("Batch created successfully!");
      } else {
        toast.error(json.error || "Failed to create batch");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingBatch(false);
    }
  }

  async function handleArchiveBatch(batch) {
    try {
      const res = await fetch(`/api/batches?id=${batch.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setArchiveModalBatch(null);
        fetchBatches(showArchivedBatches);
        fetchStudents();
        fetchStudentStats();
        setStudentOptions([]);
        toast.success(`Batch "${batch.name}" archived`);
      } else {
        toast.error(json.error || "Failed to archive batch");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleRestoreBatch(batch) {
    try {
      const res = await fetch("/api/batches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: batch.id, restore: true }),
      });
      const json = await res.json();
      if (json.success) {
        fetchBatches(showArchivedBatches);
        toast.success(`Batch "${batch.name}" restored`);
      } else {
        toast.error(json.error || "Failed to restore batch");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleCreateTeacher(e) {
    e.preventDefault();
    setCreatingTeacher(true);
    try {
      const res = await fetch("/api/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newTeacher),
      });
      const json = await res.json();
      if (json.success) {
        setShowNewTeacherModal(false);
        setNewTeacher({ full_name: "", email: "", password: "", phone: "", batch_ids: [] });
        fetchTeachers();
        fetchBatches(showArchivedBatches);
        if (json.inviteLink && navigator?.clipboard?.writeText) {
          navigator.clipboard.writeText(json.inviteLink).catch(() => {});
          toast.success(`${json.message}. Setup link copied to clipboard.`);
        } else {
          toast.success(json.message || "Teacher account created!");
        }
      } else {
        toast.error(json.error || "Failed to create teacher");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleCopyTeacherInviteLink(teacher, viaWhatsApp = false) {
    setGeneratingTeacherLinkId(teacher.id);
    try {
      const res = await fetch("/api/teachers/invite-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher_id: teacher.id }),
      });
      const json = await res.json();
      if (json.success && json.link) {
        if (viaWhatsApp && json.whatsappShareUrl) {
          window.open(json.whatsappShareUrl, "_blank", "noopener,noreferrer");
        } else {
          await navigator?.clipboard?.writeText?.(json.link);
          toast.success(`Setup invite link copied for ${teacher.full_name}`);
        }
      } else {
        toast.error(json.error || "Could not generate invite link");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGeneratingTeacherLinkId(null);
    }
  }

  async function handleAssignTeacher(e) {
    e.preventDefault();
    if (!selectedBatchForAssign || !selectedTeacherIdToAssign || assigningTeacher) return;
    setAssigningTeacher(true);
    try {
      const res = await fetch(`/api/batches/${selectedBatchForAssign.id}/teachers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacher_id: selectedTeacherIdToAssign }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setShowAssignTeacherModal(false);
        fetchBatches(showArchivedBatches);
        fetchTeachers();
        toast.success("Teacher assigned to batch successfully!");
      } else {
        toast.error(json.error || "Failed to assign teacher");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAssigningTeacher(false);
    }
  }

  // --- Handlers: Students & Soft Delete ---
  async function handleCreateStudent(e) {
    e.preventDefault();
    // A double tap used to post twice and surface a confusing duplicate error.
    if (creatingStudent) return;
    setCreatingStudent(true);
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newStudent,
          monthly_fee: newStudent.monthly_fee === "" ? null : Number(newStudent.monthly_fee),
        }),
      });
      const json = await res.json();
      if (json.success) {
        const siblingCount = json.siblings?.length || 0;
        setShowNewStudentModal(false);
        setNewStudent(EMPTY_NEW_STUDENT);
        setGuardianLookup(null);
        setStudentDuplicate(null);
        setStudentOptions([]);
        fetchStudents();
        fetchStudentStats();
        fetchBatches(showArchivedBatches);
        toast.success(
          siblingCount > 0
            ? `Student enrolled. This guardian now has ${siblingCount + 1} students.`
            : "Student enrolled successfully!"
        );
      } else if (json.code === "DUPLICATE_STUDENT") {
        setStudentDuplicate(json);
        toast.error(json.error);
      } else {
        toast.error(json.error || "Failed to enroll student");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingStudent(false);
    }
  }

  async function lookupGuardian(phone) {
    if (!isValidIndianMobile(phone)) {
      setGuardianLookup(null);
      return;
    }
    try {
      const res = await fetch(`/api/students/lookup?phone=${encodeURIComponent(phone)}`);
      const json = await res.json();
      setGuardianLookup(json.data || null);
    } catch {
      setGuardianLookup(null);
    }
  }

  function openNewStudentModal() {
    setNewStudent(EMPTY_NEW_STUDENT);
    setGuardianLookup(null);
    setStudentDuplicate(null);
    setShowNewStudentModal(true);
  }

  async function handleRolloverYear(e) {
    e.preventDefault();
    setRollingOver(true);
    setRolloverError("");
    try {
      const res = await fetch("/api/batches/rollover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          next_academic_year: rolloverYear.trim(),
          move_students: rolloverMoveStudents,
          archive_previous: rolloverArchivePrevious,
          deactivate_left: rolloverDeactivateLeavers,
          ...(rolloverPlan.length > 0
            ? {
                batches: rolloverPlan.map((batch) => ({
                  batch_id: batch.id,
                  name: batch.name.trim() || batch.original_name,
                  student_ids: rolloverMoveStudents
                    ? batch.students.filter((student) => student.carry).map((student) => student.id)
                    : [],
                })),
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setRolloverError(json.error || "Rollover failed.");
        return;
      }
      setShowRolloverModal(false);
      fetchBatches(showArchivedBatches);
      fetchStudentStats();
      setStudentOptions([]);
      if (rolloverMoveStudents) fetchStudents(showArchivedStudents);
      toast.success(
        `${json.batches_created} batches created for ${json.academic_year}` +
          (rolloverMoveStudents ? `, ${json.students_moved} students carried forward` : "") +
          (json.students_removed_from_batch > 0
            ? `, ${json.students_removed_from_batch} removed from their old batch`
            : "") +
          (json.students_marked_left > 0 ? `, ${json.students_marked_left} marked as left` : "")
      );
    } catch (err) {
      setRolloverError(err.message);
    } finally {
      setRollingOver(false);
    }
  }

  function openStudentBatches(student) {
    setStudentBatchesFor(student);
    setStudentBatchSelection(student.batch_ids || (student.batch_id ? [student.batch_id] : []));
    setStudentBatchesError("");
  }

  function toggleStudentBatch(batchId) {
    setStudentBatchSelection((current) =>
      current.includes(batchId) ? current.filter((id) => id !== batchId) : [...current, batchId]
    );
  }

  async function handleSaveStudentBatches(e) {
    e.preventDefault();
    if (!studentBatchesFor) return;
    const saving = studentBatchesFor;
    setSavingStudentBatches(true);
    setStudentBatchesError("");
    try {
      const res = await fetch("/api/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: saving.id, batch_ids: studentBatchSelection }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStudentBatchesError(json.error || "Could not save the batches");
        return;
      }
      setStudentBatchesFor(null);
      fetchStudents();
      fetchBatches(showArchivedBatches);
      fetchStudentStats();
      setStudentOptions([]);
      toast.success(
        studentBatchSelection.length > 0
          ? `Batches updated for ${saving.full_name}`
          : `${saving.full_name} is no longer on any batch`
      );
    } catch (err) {
      setStudentBatchesError(err.message);
    } finally {
      setSavingStudentBatches(false);
    }
  }

  async function handleArchiveStudent(student) {
    try {
      const res = await fetch(`/api/students?id=${student.id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        setArchiveModalStudent(null);
        setStudentOptions([]);
        fetchStudents();
        fetchStudentStats();
        fetchBatches(showArchivedBatches);
        toast.success(`Student ${student.full_name} archived`);
      } else {
        toast.error(json.error || "Failed to archive student");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleRestoreStudent(student) {
    try {
      const res = await fetch("/api/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: student.id, restore: true }),
      });
      const json = await res.json();
      if (json.success) {
        setStudentOptions([]);
        fetchStudents();
        fetchStudentStats();
        fetchBatches(showArchivedBatches);
        toast.success(`Student ${student.full_name} restored`);
      } else {
        toast.error(json.error || "Failed to restore student");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  // --- Handlers: Invoices & Payments ---
  async function handleCreateInvoice(e) {
    e.preventDefault();
    if (creatingInvoice) return;
    setCreatingInvoice(true);
    try {
      const res = await fetch("/api/fees/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newInvoice),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setShowNewInvoiceModal(false);
        setNewInvoice({ student_id: "", package_id: "", title: "Tuition Fee", amount_due: "", due_date: new Date().toISOString().split("T")[0] });
        fetchInvoices();
        toast.success("Fee invoice generated successfully!");
      } else {
        toast.error(json.error || "Failed to create invoice");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingInvoice(false);
    }
  }

  async function handlePreviewBulkInvoice() {
    if (!bulkInvoice.batch_id || !bulkInvoice.title.trim() || !bulkInvoice.due_date) {
      toast.error("Choose a batch (or All Active Batches), a description and a due date");
      return;
    }
    const isAll = bulkInvoice.batch_id === "__ALL__";
    setPreviewingBulk(true);
    setBulkPreview(null);
    try {
      const res = await fetch("/api/fees/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isAll ? { bulk_all_batches: true } : { bulk_batch_id: bulkInvoice.batch_id }),
          preview: true,
          package_id: bulkInvoice.package_id || null,
          title: bulkInvoice.title.trim(),
          amount_due: bulkInvoice.amount_due,
          due_date: bulkInvoice.due_date,
        }),
      });
      const json = await res.json();
      if (json.success && json.preview) {
        setBulkPreview(json);
      } else {
        toast.error(json.error || "Could not preview invoices");
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setPreviewingBulk(false);
    }
  }

  async function handleCreateBulkInvoice(e) {
    e.preventDefault();
    if (!bulkInvoice.batch_id || !bulkInvoice.title.trim() || !bulkInvoice.due_date) {
      toast.error("Choose a batch, a description and a due date");
      return;
    }
    const isAll = bulkInvoice.batch_id === "__ALL__";
    setCreatingBulkInvoice(true);
    try {
      const res = await fetch("/api/fees/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isAll ? { bulk_all_batches: true } : { bulk_batch_id: bulkInvoice.batch_id }),
          package_id: bulkInvoice.package_id || null,
          title: bulkInvoice.title.trim(),
          amount_due: bulkInvoice.amount_due,
          due_date: bulkInvoice.due_date,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setShowBulkInvoiceModal(false);
        setBulkPreview(null);
        setBulkInvoice({
          batch_id: "",
          package_id: "",
          title: "Monthly Tuition Fee",
          amount_due: "",
          due_date: new Date().toISOString().split("T")[0],
        });
        fetchInvoices();
        toast.success(
          `Generated ${json.createdCount} fee invoices${isAll ? " across all active batches" : " for cohort"}!`
        );
      } else {
        toast.error(json.error || "Failed to generate bulk invoices");
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setCreatingBulkInvoice(false);
    }
  }

  function openCollectModal(inv) {
    const balancePaise = Math.max(0, Number(inv.amount_due || 0) - Number(inv.amount_paid || 0));
    setSelectedInvoiceForPayment(inv);
    setPaymentForm({
      amount: (balancePaise / 100).toString(),
      payment_mode: "cash",
      reference_no: "",
      notes: "",
      send_whatsapp: Boolean(inv.student?.guardian_phone && !isQuotaReached),
    });
    setShowPaymentModal(true);
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!selectedInvoiceForPayment || recordingPayment) return;
    setRecordingPayment(true);
    const wantsWhatsApp = Boolean(paymentForm.send_whatsapp);
    try {
      const res = await fetch("/api/fees/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_id: selectedInvoiceForPayment.id,
          ...paymentForm,
          send_whatsapp: wantsWhatsApp,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setShowPaymentModal(false);
        setPaymentForm({
          amount: "",
          payment_mode: "cash",
          reference_no: "",
          notes: "",
          send_whatsapp: true,
        });
        setPaymentsPage(1);
        fetchInvoices();
        fetchRecentPayments(1);
        if (json.whatsapp?.usedThisMonth !== undefined && institute) {
          setInstitute((prev) => ({
            ...prev,
            messages_sent_this_month: json.whatsapp.usedThisMonth,
          }));
        }
        if (json.whatsapp?.attempted) {
          fetchMessageJobs();
        }
        setModalDocData(json.data);
        setModalDocType("receipt");
        setReceiptModalOpen(true);
        if (wantsWhatsApp && json.whatsapp?.ok) {
          toast.success("Payment recorded & WhatsApp receipt sent!");
        } else if (wantsWhatsApp && !json.whatsapp?.ok) {
          toast.error(
            `Payment recorded, but WhatsApp receipt failed: ${json.whatsapp?.error || "check provider"}`
          );
        } else {
          toast.success("Payment recorded & receipt generated!");
        }
      } else {
        toast.error(json.error || "Failed to record payment");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRecordingPayment(false);
    }
  }

  async function executeSendReceiptWhatsApp(payment) {
    if (!payment?.student?.guardian_phone) {
      toast.error("Student has no guardian WhatsApp phone on file.");
      return;
    }
    setSendingReceiptId(payment.id);
    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "fee_paid",
          recipients: [
            {
              student_id: payment.student_id,
              student_name: payment.student?.full_name || "Student",
              guardian_name: payment.student?.guardian_name || "Parent",
              guardian_phone: payment.student.guardian_phone,
              amount: formatCurrency(payment.amount),
              payment_mode: formatPaymentModeLabel(payment.payment_mode),
              payment_date: formatDate(payment.payment_date),
              receipt_no: payment.receipt_no,
            },
          ],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 429) {
        toast.info(json.error || "Please wait a few seconds before sending this receipt again.");
        return;
      }
      if (res.ok && json.success && json.successCount > 0) {
        toast.success(`WhatsApp receipt sent to ${payment.student.guardian_phone}`);
        if (json.usedThisMonth !== undefined && institute) {
          setInstitute((prev) => ({
            ...prev,
            messages_sent_this_month: json.usedThisMonth,
          }));
        }
        fetchMessageJobs();
      } else {
        toast.error(`Failed to send receipt: ${json.error || "WhatsApp dispatch error"}`);
      }
    } catch (err) {
      toast.error(err.message || "Could not send WhatsApp receipt");
    } finally {
      setSendingReceiptId(null);
    }
  }

  function handleSendReceiptWhatsApp(payment) {
    if (!payment?.student?.guardian_phone) {
      toast.error("Student has no guardian WhatsApp phone on file.");
      return;
    }
    if (isQuotaReached) {
      toast.error("Yearly WhatsApp credit allowance reached.");
      return;
    }
    setConfirmDialog({
      title: "Send WhatsApp receipt?",
      description: `Send receipt ${payment.receipt_no} (${formatCurrency(payment.amount)} via ${formatPaymentModeLabel(payment.payment_mode)}) to ${payment.student.guardian_phone}.`,
      confirmLabel: "Send receipt",
      danger: false,
      holdToConfirm: false,
      onConfirm: () => executeSendReceiptWhatsApp(payment),
    });
  }

  async function executeSendFeeReminder(inv) {
    const parentName = inv.student?.guardian_name || inv.student?.full_name || "Parent";
    const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
    setSendingReminderId(inv.id);
    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "fee_reminder",
          recipients: [
            {
              student_id: inv.student_id,
              student_name: inv.student?.full_name,
              guardian_name: parentName,
              guardian_phone: inv.student?.guardian_phone,
              invoice_no: inv.invoice_no,
              amount_due: formatCurrency(balancePaise),
              due_date: formatDate(inv.due_date),
            },
          ],
        }),
      });

      const json = await res.json();
      if (json.success && json.successCount > 0) {
        toast.success(`WhatsApp fee reminder sent to ${inv.student?.guardian_phone}`);
        if (json.usedThisMonth !== undefined && institute) {
          setInstitute({ ...institute, messages_sent_this_month: json.usedThisMonth });
        }
        fetchMessageJobs();
      } else {
        toast.error(`Failed to send: ${json.error || "WhatsApp dispatch error"}`);
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setSendingReminderId(null);
    }
  }

  function handleSendFeeReminder(inv) {
    const parentName = inv.student?.guardian_name || inv.student?.full_name || "Parent";
    const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
    setConfirmDialog({
      title: "Send WhatsApp fee reminder?",
      description: `Send a reminder to ${parentName} for ${formatCurrency(balancePaise)} (invoice ${inv.invoice_no}).`,
      confirmLabel: "Send reminder",
      danger: false,
      holdToConfirm: false,
      onConfirm: () => executeSendFeeReminder(inv),
    });
  }

  // --- Handlers: Settings & Branding ---
  async function handleSaveSettings(e) {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const res = await fetch("/api/admin/institutes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: institute.id, ...settingsForm }),
      });
      const json = await res.json();
      if (json.success) {
        setInstitute((prev) => (prev ? { ...prev, ...json.data } : json.data));
        toast.success("Campus details updated successfully!");
      } else {
        toast.error(json.error || "Failed to update settings");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleLogoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2MB");
      return;
    }
    if (logoObjectUrlRef.current) {
      URL.revokeObjectURL(logoObjectUrlRef.current);
      logoObjectUrlRef.current = null;
    }
    const nextUrl = URL.createObjectURL(file);
    logoObjectUrlRef.current = nextUrl;
    setLogoFile(file);
    setLogoPreview(nextUrl);
  }

  useEffect(() => {
    return () => {
      if (logoObjectUrlRef.current) {
        URL.revokeObjectURL(logoObjectUrlRef.current);
      }
    };
  }, []);

  async function handleSaveBranding(e) {
    e.preventDefault();
    setIsSavingBranding(true);
    setBrandingSuccess("");
    try {
      const formData = new FormData();
      if (logoFile) formData.append("file", logoFile);
      formData.append("banner_color", bannerColor);

      const res = await fetch("/api/institutes/upload-logo", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (json.success) {
        setInstitute(prev => ({
          ...prev,
          ...(json.logo_url ? { logo_url: json.logo_url } : {}),
          banner_color: json.banner_color || bannerColor,
        }));
        setLogoFile(null);
        if (logoObjectUrlRef.current) {
          URL.revokeObjectURL(logoObjectUrlRef.current);
          logoObjectUrlRef.current = null;
        }
        if (json.logo_url) setLogoPreview(json.logo_url);
        setBrandingSuccess("Branding updated and applied across receipts, report cards, and admission links.");
        toast.success("Institute branding saved!");
        setTimeout(() => setBrandingSuccess(""), 4000);
      } else {
        toast.error(json.error || "Failed to update branding");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsSavingBranding(false);
    }
  }

  async function handleToggleAutopilot() {
    const nextVal = !feeAutopilot;
    setIsUpdatingAutopilot(true);
    try {
      const res = await fetch("/api/admin/institutes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: institute.id, fee_reminder_autopilot: nextVal }),
      });
      const json = await res.json();
      if (json.success) {
        setFeeAutopilot(nextVal);
        setInstitute(prev => ({ ...prev, fee_reminder_autopilot: nextVal }));
        toast.success(nextVal ? "Fee Reminder Autopilot Activated (Daily 12 PM IST)" : "Fee Reminder Autopilot Paused");
      } else {
        toast.error(json.error || "Failed to update autopilot");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsUpdatingAutopilot(false);
    }
  }

  async function handleTestWhatsApp(e) {
    e.preventDefault();
    if (!testPhone.trim()) {
      toast.error("Please provide a destination phone number");
      return;
    }
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test_to_phone: testPhone }),
      });
      const json = await res.json();
      setTestResult(json);
      if (json.usedThisMonth !== undefined && institute) {
        setInstitute({ ...institute, messages_sent_this_month: json.usedThisMonth });
      }
      if (json.success && json.whatsapp_verified_at) {
        setInstitute(prev => ({ ...prev, whatsapp_verified_at: json.whatsapp_verified_at }));
      }
    } catch (err) {
      setTestResult({ success: false, error: err.message });
    } finally {
      setTestingConnection(false);
    }
  }

  async function fetchWaTemplates() {
    setLoadingWaTemplates(true);
    try {
      const res = await fetch("/api/whatsapp/templates");
      const json = await res.json();
      if (json.success && json.templates) {
        setWaTemplates(json.templates);
      } else if (json.error) {
        toast.error(json.error);
      }
      setWaTemplatesFetched(true);
    } catch (err) {
      console.error(err);
      toast.error("Failed to fetch WhatsApp templates");
    } finally {
      setLoadingWaTemplates(false);
    }
  }

  // Computed Quota Metrics for WhatsApp Outbox
  const effectiveLimit = resolveEffectiveLimit(institute);
  const messagesUsedThisMonth = getEffectiveUsedForCurrentMonth(institute);
  const isQuotaReached = effectiveLimit <= 0 || messagesUsedThisMonth >= effectiveLimit;
  const usagePercentage = effectiveLimit > 0 ? Math.min(100, Math.round((messagesUsedThisMonth / effectiveLimit) * 100)) : 100;

  const usageBarColor =
    usagePercentage >= 100 ? "bg-danger" :
    usagePercentage >= 90 ? "bg-danger/85" :
    usagePercentage >= 75 ? "bg-light-muted" :
    "bg-accent";

  const trialState = computeTrialState(institute);
  const activeBatchList = batches.filter(b => !b.deleted_at);

  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@coachingpulse.in";

  // Every dialog in this ledger shares one keyboard contract: Escape closes the
  // open one, Tab stays inside it, and focus returns to the trigger afterwards.
  useDialogKeys(Boolean(archiveModalStudent), () => setArchiveModalStudent(null));
  useDialogKeys(Boolean(archiveModalBatch), () => setArchiveModalBatch(null));
  useDialogKeys(showNewBatchModal, () => setShowNewBatchModal(false));
  useDialogKeys(showNewStudentModal, () => setShowNewStudentModal(false));
  useDialogKeys(showNewTeacherModal, () => setShowNewTeacherModal(false));
  useDialogKeys(Boolean(showAssignTeacherModal && selectedBatchForAssign), () => setShowAssignTeacherModal(false));
  useDialogKeys(showNewInvoiceModal, () => setShowNewInvoiceModal(false));
  useDialogKeys(Boolean(showPaymentModal && selectedInvoiceForPayment), () => setShowPaymentModal(false));
  useDialogKeys(Boolean(editInvoice), () => setEditInvoice(null));
  useDialogKeys(showBulkInvoiceModal, () => setShowBulkInvoiceModal(false));

  // Reset student pagination when filters change
  useEffect(() => {
    setStudentPage(1);
  }, [searchStudent, filterBatchId, showArchivedStudents, studentSortField, studentSortDir]);

  // Search, filter, sort and paging run on the server; the roster never has to
  // be loaded whole just to show 25 rows.
  useEffect(() => {
    if (loading) return;
    fetchStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loading,
    studentPage,
    searchStudent,
    filterBatchId,
    showArchivedStudents,
    studentSortField,
    studentSortDir,
  ]);

  useEffect(() => {
    if (!showRolloverModal) return;
    const timer = setTimeout(fetchRolloverPreview, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRolloverModal, rolloverYear]);

  // Typing filters a long roster, so let the keystroke paint before the
  // expensive filter and sort run.
  useEffect(() => {
    const timer = setTimeout(() => setSearchStudent(searchStudentInput), 180);
    return () => clearTimeout(timer);
  }, [searchStudentInput]);

  useEffect(() => { setInvoicePage(1); }, [feeFilterBatchId, feeFilterStatus]);
  useEffect(() => { setJobPage(1); }, [messageJobs.length]);

  useEffect(() => {
    if (activeTab === "fees") fetchRecentPayments(paymentsPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, paymentsPage]);

  useEffect(() => {
    if (activeTab === "settings") fetchAuditLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const [invoicePage, setInvoicePage] = useState(1);
  const [jobPage, setJobPage] = useState(1);
  const INVOICES_PER_PAGE = 25;
  const JOBS_PER_PAGE = 20;

  // Computed Overview Metrics
  const totalStudents = rosterTotal;
  const totalBatches = batches.filter(b => !b.deleted_at && b.is_active).length;
  const totalTeachers = teachers.length;
  let totalRevenueCollectedPaise = 0;
  let totalRevenueDuePaise = 0;
  invoices.forEach(inv => {
    if (inv.status === "cancelled") return;
    totalRevenueCollectedPaise += Number(inv.amount_paid || 0);
    totalRevenueDuePaise += Number(inv.amount_due || 0);
  });

  // Overview Command Center Action Items
  const todayStr = new Date().toISOString().split("T")[0];
  const overdueInvoices = invoices.filter(
    inv => inv.status !== "paid" && inv.status !== "cancelled" && inv.due_date < todayStr
  );
  const dueSoonInvoices = invoices.filter(inv => {
    if (inv.status === "paid" || inv.status === "cancelled" || inv.due_date < todayStr) return false;
    const dueTime = new Date(inv.due_date).getTime();
    const nowTime = new Date(todayStr).getTime();
    const diffDays = Math.ceil((dueTime - nowTime) / (1000 * 60 * 60 * 24));
    return diffDays <= 7;
  });

  const totalOverdueBalancePaise = overdueInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid)),
    0
  );
  const totalDueSoonBalancePaise = dueSoonInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.amount_due) - Number(inv.amount_paid)),
    0
  );

  const unassignedCount = unassignedTotal;

  function toggleStudentSort(field) {
    if (studentSortField === field) {
      setStudentSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setStudentSortField(field);
      setStudentSortDir("asc");
    }
    setStudentPage(1);
  }

  const totalStudentPages = Math.max(1, Math.ceil(studentFilterTotal / STUDENTS_PER_PAGE));

  // Fee Tab Sticky Filtered Invoices
  const filteredInvoices = useMemo(() => {
    const optionMap = new Map(studentOptions.map((s) => [String(s.id), s]));
    const selectedBatchName = feeFilterBatchId
      ? batches.find((b) => b.id === feeFilterBatchId)?.name
      : null;

    return invoices.filter((inv) => {
      let matchesBatch = true;
      if (feeFilterBatchId) {
        const opt = optionMap.get(String(inv.student_id));
        if (opt && Array.isArray(opt.batch_ids) && opt.batch_ids.length > 0) {
          matchesBatch = opt.batch_ids.map(String).includes(String(feeFilterBatchId));
        } else if (inv.student?.batch_id) {
          matchesBatch = String(inv.student.batch_id) === String(feeFilterBatchId);
        } else {
          matchesBatch = Boolean(selectedBatchName && inv.student?.batches?.name === selectedBatchName);
        }
      }
      const matchesStatus = !feeFilterStatus
        ? true
        : feeFilterStatus === "overdue"
        ? inv.status !== "paid" && inv.status !== "cancelled" && inv.due_date < todayStr
        : inv.status === feeFilterStatus;
      return matchesBatch && matchesStatus;
    });
  }, [invoices, feeFilterBatchId, feeFilterStatus, batches, studentOptions, todayStr]);

  const invoicePageCount = Math.max(1, Math.ceil(filteredInvoices.length / INVOICES_PER_PAGE));
  const safeInvoicePage = Math.min(invoicePage, invoicePageCount);
  const paginatedInvoices = filteredInvoices.slice(
    (safeInvoicePage - 1) * INVOICES_PER_PAGE,
    safeInvoicePage * INVOICES_PER_PAGE
  );

  const jobPageCount = Math.max(1, Math.ceil(messageJobs.length / JOBS_PER_PAGE));
  const safeJobPage = Math.min(jobPage, jobPageCount);
  const paginatedJobs = messageJobs.slice(
    (safeJobPage - 1) * JOBS_PER_PAGE,
    safeJobPage * JOBS_PER_PAGE
  );

  let filteredFeeDuePaise = 0;
  let filteredFeePaidPaise = 0;
  filteredInvoices.forEach(inv => {
    if (inv.status === "cancelled") return;
    filteredFeeDuePaise += Number(inv.amount_due || 0);
    filteredFeePaidPaise += Number(inv.amount_paid || 0);
  });

  const navItems = [
    { id: "overview", label: "Overview", icon: School },
    { id: "batches", label: "Batches", icon: Layers, count: totalBatches },
    { id: "students", label: "Students", icon: Users, count: totalStudents },
    { id: "teachers", label: "Teachers", icon: UserCheck, count: totalTeachers },
    { id: "fees", label: "Fees", icon: Receipt, count: overdueInvoices.length > 0 ? overdueInvoices.length : null, warn: overdueInvoices.length > 0 },
    { id: "analytics", label: "Attendance", icon: TrendingUp },
    { id: "messages", label: "Messages", icon: MessageSquare },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  if (loading) {
    return <PortalSkeleton label="Loading institute ledger" />;
  }

  return (
    <>
    <PortalShell
      profile={profile}
      institute={institute}
      navItems={navItems}
      primaryIds={["overview", "batches", "students", "fees"]}
      mobileIds={["overview", "students", "fees"]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      search={
        <SearchExpand
          label="Find student"
          placeholder="Student name, roll number, or phone"
          query={searchStudentInput}
          onQueryChange={(value) => {
            setSearchStudentInput(value);
          }}
          hotkey
        >
          {searchStudentInput.trim() ? (
            <div className="space-y-1">
              {students.length === 0 ? (
                <p className="px-3 py-3 text-xs text-light-muted">
                  No students match &quot;{searchStudentInput.trim()}&quot;.
                </p>
              ) : (
                students.slice(0, 8).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setActiveTab("students");
                      setSelectedStudentForProfile(s);
                      setProfileModalOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md px-3 text-left text-sm hover:bg-surface-2"
                  >
                    <span className="truncate font-semibold text-light">{s.full_name}</span>
                    <span className="tnum shrink-0 text-xs text-light-muted">
                      {s.roll_no ? `#${s.roll_no}` : s.guardian_phone}
                    </span>
                  </button>
                ))
              )}
              <button
                type="button"
                onClick={() => setActiveTab("students")}
                className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-light/10 text-xs font-semibold text-accent hover:bg-surface-2"
              >
                View full roster results
              </button>
            </div>
          ) : null}
        </SearchExpand>
      }
      statusStrip={`${institute?.plan_tier || "Starter"} plan · ${Math.max(
        0,
        effectiveLimit - messagesUsedThisMonth
      ).toLocaleString("en-IN")} credits left · Signed in as Director`}
      railFooter={
        <>
          <button
            type="button"
            onClick={() => setActiveTab("messages")}
            className="w-full space-y-2 rounded-md p-3 text-left hover:bg-surface-2"
          >
            <span className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold uppercase tracking-[0.12em] text-light-muted">
                WhatsApp quota
              </span>
              <span className="tnum text-light-muted">
                {messagesUsedThisMonth}/{effectiveLimit === 0 ? "0 (Paused)" : effectiveLimit}
              </span>
            </span>
            {effectiveLimit > 0 && (
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                <span
                  className={`block h-full w-full origin-left ${usageBarColor}`}
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, usagePercentage / 100))})`,
                  }}
                />
              </span>
            )}
            <span className="tnum block text-[11px] text-light-muted">
              {isQuotaReached
                ? "Yearly credit limit reached (0 left)"
                : `${Math.max(0, effectiveLimit - messagesUsedThisMonth).toLocaleString("en-IN")} credits left (${usagePercentage}% used)`}
            </span>
          </button>

          {institute?.slug && (
            <button
              type="button"
              onClick={handleCopyAdmitLink}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md border border-light/10 px-3 text-[11px] font-medium text-light hover:bg-surface-2"
            >
              <span className="tnum truncate">/admit/{institute.slug}</span>
              {copiedAdmitLink ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-light-muted" aria-hidden="true" />
              )}
            </button>
          )}
        </>
      }
    >
          {activeTab === "overview" && (
            <div className="space-y-8 fade-in">
              <PageHeader
                eyebrow={`Today · ${formatDate(todayStr)}`}
                title={institute?.name || "Director overview"}
                sentence="Attendance, fees, and WhatsApp messages for your institute in one view."
                actions={
                  overdueInvoices.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFeeFilterBatchId("");
                        setFeeFilterStatus("overdue");
                        setActiveTab("fees");
                      }}
                      className="inline-flex min-h-[48px] items-center justify-center rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
                    >
                      Collect overdue fees
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openNewStudentModal}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add student</span>
                    </button>
                  )
                }
              />

              <UsageBanners
                trialState={trialState}
                isQuotaReached={isQuotaReached}
                usagePercentage={usagePercentage}
                effectiveLimit={effectiveLimit}
                messagesUsedThisMonth={messagesUsedThisMonth}
                onUpgrade={() => setShowPlanUpgradeModal(true)}
              />

              {!activeBatchList.length && (
                <FirstRunSetup
                  onBatchCreated={() => fetchBatches(showArchivedBatches)}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              <OnboardingChecklist
                institute={institute}
                students={students}
                studentCount={rosterTotal}
                batches={batches}
                invoices={invoices}
                onNavigate={(tab) => setActiveTab(tab)}
                onInstituteUpdate={(patch) => setInstitute((prev) => ({ ...prev, ...patch }))}
              />

              <LedgerStrip
                items={[
                  {
                    label: "Active students",
                    value: totalStudents.toLocaleString("en-IN"),
                    hint: `Across ${totalBatches} active batches`,
                  },
                  {
                    label: "Fees collected",
                    value: formatCurrency(totalRevenueCollectedPaise),
                    hint: `${totalBatches} batches · ${totalTeachers} teachers`,
                  },
                  {
                    label: "Dues outstanding",
                    value: formatCurrency(
                      Math.max(0, totalRevenueDuePaise - totalRevenueCollectedPaise)
                    ),
                    tone:
                      totalRevenueDuePaise - totalRevenueCollectedPaise > 0
                        ? "danger"
                        : undefined,
                    hint: `${overdueInvoices.length} overdue ${
                      overdueInvoices.length === 1 ? "invoice" : "invoices"
                    }`,
                  },
                  {
                    label: "Credits left this year",
                    value:
                      effectiveLimit === 0
                        ? "Paused"
                        : Math.max(0, effectiveLimit - messagesUsedThisMonth).toLocaleString(
                            "en-IN"
                          ),
                    tone:
                      isQuotaReached || usagePercentage >= 80 ? "danger" : undefined,
                    hint: `${messagesUsedThisMonth.toLocaleString("en-IN")} of ${
                      effectiveLimit === 0 ? "0" : effectiveLimit.toLocaleString("en-IN")
                    } used`,
                  },
                ]}
              />

              {(() => {
                const items = [];
                if (overdueInvoices.length > 0) {
                  items.push({
                    key: "overdue",
                    title: `${overdueInvoices.length} overdue ${
                      overdueInvoices.length === 1 ? "invoice" : "invoices"
                    }`,
                    detail: `${formatCurrency(totalOverdueBalancePaise)} unpaid`,
                    actionLabel: "Open fees",
                    tone: "danger",
                    onClick: () => {
                      setFeeFilterBatchId("");
                      setFeeFilterStatus("overdue");
                      setActiveTab("fees");
                    },
                  });
                }
                if (dueSoonInvoices.length > 0) {
                  items.push({
                    key: "due",
                    title: `${dueSoonInvoices.length} ${
                      dueSoonInvoices.length === 1 ? "invoice" : "invoices"
                    } due in 7 days`,
                    detail: `${formatCurrency(totalDueSoonBalancePaise)} coming due`,
                    actionLabel: "Open fees",
                    onClick: () => {
                      setFeeFilterBatchId("");
                      setFeeFilterStatus("");
                      setActiveTab("fees");
                    },
                  });
                }
                if (isQuotaReached || usagePercentage >= 80) {
                  items.push({
                    key: "quota",
                    title: isQuotaReached
                      ? "WhatsApp quota is used up"
                      : `WhatsApp quota at ${usagePercentage}%`,
                    detail:
                      effectiveLimit === 0
                        ? "Messaging is paused because the yearly credit limit is 0."
                        : `${Math.max(
                            0,
                            effectiveLimit - messagesUsedThisMonth
                          ).toLocaleString("en-IN")} credits left this year.`,
                    actionLabel: "Open messages",
                    tone: "danger",
                    onClick: () => setActiveTab("messages"),
                  });
                }
                if (unassignedCount > 0) {
                  items.push({
                    key: "unassigned",
                    title: `${unassignedCount} ${
                      unassignedCount === 1 ? "student is" : "students are"
                    } not in a batch`,
                    detail: "Assign a batch so they show up in roll-call and fees.",
                    actionLabel: "Open students",
                    onClick: () => setActiveTab("students"),
                  });
                }

                return (
                  <section className="space-y-3">
                    <div className="flex items-end justify-between gap-3">
                      <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light sm:text-[28px]">
                        Needs attention
                      </h2>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                        {items.length === 0 ? "Clear" : `${items.length} open`}
                      </span>
                    </div>
                    {items.length === 0 ? (
                      <p className="border-y border-light/10 py-6 text-sm text-light-muted">
                        Nothing pending today.
                      </p>
                    ) : (
                      <div className="border-y border-light/10">
                        {items.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={item.onClick}
                            className="flex min-h-[56px] w-full items-center justify-between gap-4 border-b border-light/10 px-1 text-left last:border-b-0 hover:bg-surface-2"
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <span
                                aria-hidden="true"
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  item.tone === "danger" ? "bg-danger" : "bg-light-muted"
                                }`}
                              />
                              <span className="min-w-0">
                                <span className="block text-[15px] font-semibold leading-snug text-light">
                                  {item.title}
                                </span>
                                <span className="mt-0.5 block text-[13px] leading-snug text-light-muted">
                                  {item.detail}
                                </span>
                              </span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-light">
                              <span>{item.actionLabel}</span>
                              <ChevronRight className="h-4 w-4 text-light-muted" aria-hidden="true" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })()}

              <section className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-light sm:text-[28px]">
                    Today by batch
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("batches")}
                    className="min-h-[44px] text-xs font-semibold text-light-muted hover:text-light"
                  >
                    All batches
                  </button>
                </div>
                {activeBatchList.length === 0 ? (
                  <p className="border-y border-light/10 py-6 text-sm text-light-muted">
                    No active batches yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto border-y border-light/10">
                    <table className="w-full text-left text-sm">
                      <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                        <tr className="border-b border-light/10">
                          <th className="py-2.5 pr-4 font-semibold">Batch</th>
                          <th className="py-2.5 pr-4 font-semibold">Academic year</th>
                          <th className="py-2.5 pl-4 text-right font-semibold">Students</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light/10">
                        {activeBatchList.slice(0, 8).map((b) => (
                          <tr key={b.id} className="h-[52px] hover:bg-surface-2">
                            <td className="pr-4 font-semibold text-light">{b.name}</td>
                            <td className="tnum pr-4 text-[13px] text-light-muted">
                              {b.academic_year || "-"}
                            </td>
                            <td className="tnum pl-4 text-right font-semibold text-light">
                              {(b.student_count ?? 0).toLocaleString("en-IN")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="flex flex-wrap items-center gap-2 border-t border-light/10 pt-5">
                <button type="button" onClick={openNewStudentModal} className="btn-secondary">
                  Add student
                </button>
                <button type="button" onClick={openNewInvoiceModal} className="btn-secondary">
                  Create invoice
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("messages")}
                  className="btn-secondary"
                >
                  Send message
                </button>
                <button
                  type="button"
                  onClick={() => setShowExcelImportModal(true)}
                  className="btn-secondary"
                >
                  Import Excel
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewBatchModal(true)}
                  className="btn-secondary"
                >
                  Create batch
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewTeacherModal(true)}
                  className="btn-secondary"
                >
                  Add teacher
                </button>
              </section>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 2: BATCHES MANAGEMENT                                    */}
          {/* ============================================================ */}
          {activeTab === "batches" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Batches"
                title="Batches"
                sentence="Manage coaching cohorts, assign faculty, and share your public admission link."
                actions={
                  <>
                    {institute?.slug && (
                      <button
                        type="button"
                        onClick={handleCopyAdmitLink}
                        className="btn-secondary"
                      >
                        {copiedAdmitLink ? <Check className="h-4 w-4 text-accent" aria-hidden="true" /> : <Copy className="h-4 w-4 text-light-muted" aria-hidden="true" />}
                        <span className="tnum">/admit/{institute.slug}</span>
                      </button>
                    )}

                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-1 text-xs text-light-muted">
                      <input
                        type="checkbox"
                        checked={showArchivedBatches}
                        onChange={e => {
                          setShowArchivedBatches(e.target.checked);
                          fetchBatches(e.target.checked);
                        }}
                        className="h-4 w-4 rounded border-light/20 accent-accent"
                      />
                      <span>Show Archived</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        const base = activeBatchList[0]?.academic_year || currentAcademicYear();
                        setRolloverYear(nextAcademicYear(base));
                        setRolloverError("");
                        setShowRolloverModal(true);
                      }}
                      className="btn-secondary"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>Roll over year</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowNewBatchModal(true)}
                      className="btn-primary"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>New batch</span>
                    </button>
                  </>
                }
              />

              <UsageBanners
                trialState={trialState}
                isQuotaReached={isQuotaReached}
                usagePercentage={usagePercentage}
                effectiveLimit={effectiveLimit}
                messagesUsedThisMonth={messagesUsedThisMonth}
                onUpgrade={() => setShowPlanUpgradeModal(true)}
              />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {batches.map(b => {
                  const isArchived = Boolean(b.deleted_at);
                  return (
                    <div
                      key={b.id}
                      className={`space-y-4 rounded-[12px] border p-5 ${
                        isArchived
                          ? "border-danger/30 border-l-[3px] border-l-danger bg-deep opacity-80"
                          : "border-light/10 bg-surface-1"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">{b.name}</h3>
                            {isArchived && (
                              <span className="text-[11px] uppercase font-semibold px-2 py-0.5 bg-danger-soft text-danger rounded">
                                Archived
                              </span>
                            )}
                          </div>
                          <span className="text-xs tnum text-light-muted tnum">
                            {b.academic_year || "2026-2027"}
                          </span>
                        </div>
                        <span className="tnum shrink-0 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-light">
                          {b.student_count || 0} students
                        </span>
                      </div>

                      <div className="space-y-3 border-t border-light/10 pt-4">
                        <div className="min-w-0">
                          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                            Assigned teachers
                          </span>
                          <span className="block text-[13px] leading-relaxed text-light">
                            {b.assigned_teachers?.length > 0
                              ? b.assigned_teachers.map(t => t.full_name).join(", ")
                              : <span className="text-light-muted">No teacher assigned</span>}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!isArchived ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openBatchMembers(b)}
                                className="inline-flex min-h-[44px] items-center rounded-md border border-light/15 bg-surface-1 px-3.5 text-[13px] font-semibold text-light hover:bg-surface-2"
                              >
                                Students
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBatchForAssign(b);
                                  setSelectedTeacherIdToAssign("");
                                  setShowAssignTeacherModal(true);
                                }}
                                className="inline-flex min-h-[44px] items-center rounded-md border border-light/15 bg-surface-1 px-3.5 text-[13px] font-semibold text-light hover:bg-surface-2"
                              >
                                Assign teacher
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveModalBatch(b)}
                                className="ml-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-light-muted hover:bg-danger-soft/50 hover:text-danger"
                                title="Archive batch"
                                aria-label={`Archive ${b.name}`}
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreBatch(b)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-3.5 text-[13px] font-semibold text-light hover:bg-accent/15"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore batch</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 3: STUDENTS DIRECTORY & EXCEL IMPORT                     */}
          {/* ============================================================ */}
          {activeTab === "students" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Students"
                title="Students"
                sentence="Search, enroll, import via Excel, transfer batches, and archive records."
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() => setShowExcelImportModal(true)}
                      className="btn-secondary"
                    >
                      <UploadCloud className="h-4 w-4" aria-hidden="true" />
                      <span>Import Excel</span>
                    </button>
                    <a
                      href={`/api/students/export?include_archived=${showArchivedStudents}${filterBatchId ? `&batch_id=${filterBatchId}` : ""}`}
                      download
                      className="btn-secondary"
                      title="Export the current roster as CSV"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Export CSV</span>
                    </a>
                    <button
                      type="button"
                      onClick={openNewStudentModal}
                      className="btn-primary"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Enroll student</span>
                    </button>
                  </>
                }
              />

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-surface-1 p-3.5 rounded-lg border border-light/10">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-light-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={studentSearchInputRef}
                      type="text"
                      aria-label="Search students by name, roll number, or guardian phone"
                      placeholder="Search student by name, roll, or phone..."
                      value={searchStudentInput}
                      onChange={e => setSearchStudentInput(e.target.value)}
                      className="field !pl-10 !pr-16"

                    />
                    <kbd className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] tnum bg-surface-2 border border-light/10 rounded text-light-subtle pointer-events-none">
                      {shortcutHint}
                    </kbd>
                  </div>

                  <div className="shrink-0 sm:w-60">
                    <select
                      aria-label="Filter students by batch"
                      value={filterBatchId}
                      onChange={e => setFilterBatchId(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">All batches</option>
                      {batches.map(b => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-light-muted cursor-pointer shrink-0 min-h-[44px] px-1">
                  <input
                    type="checkbox"
                    checked={showArchivedStudents}
                    onChange={e => {
                      setShowArchivedStudents(e.target.checked);
                    }}
                    className="h-4 w-4 rounded border-light/20 accent-accent"
                  />
                  <span>Show Archived Students</span>
                </label>
              </div>

              <UsageBanners
                trialState={trialState}
                isQuotaReached={isQuotaReached}
                usagePercentage={usagePercentage}
                effectiveLimit={effectiveLimit}
                messagesUsedThisMonth={messagesUsedThisMonth}
                onUpgrade={() => setShowPlanUpgradeModal(true)}
              />

              {/* Recent roster imports, revertable while their students are untouched */}
              {recentImports.length > 0 && (
                <div className="panel p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-light-muted">
                      Recent imports
                    </h3>
                    <span className="text-[11px] text-light-subtle">
                      Undo removes only the rows that import added
                    </span>
                  </div>
                  <div className="divide-y divide-light/10">
                    {recentImports.map((item) => (
                      <div
                        key={item.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-light">
                            {item.insert} new, {item.update} updated
                          </span>
                          <span className="text-light-muted"> · {formatDate(item.created_at)}</span>
                        </div>
                        {item.reverted_at ? (
                          <span className="text-[11px] font-semibold text-light-muted">
                            Reverted
                          </span>
                        ) : item.inserted_ids.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleRevertImport(item.id)}
                            disabled={revertingImportId === item.id}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[44px] rounded-md bg-deep border border-light/20 text-[11px] font-semibold text-danger disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>
                              {revertingImportId === item.id ? "Reverting..." : "Revert this import"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-light-subtle">No new rows</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mobile Stacked Cards (Attio 3px left-accent pattern) */}
              <div className="md:hidden space-y-3">
                {students.length === 0 ? (
                  <div className="panel py-8 text-center text-light-muted text-xs">
                    No students found matching your criteria.
                  </div>
                ) : (
                  students.map(s => {
                    const isArchived = Boolean(s.deleted_at);
                    return (
                      <div
                        key={s.id}
                        className={`bg-surface-1 border border-light/10 border-l-[3px] rounded-[10px] p-4 space-y-3 ${
                          isArchived ? "border-l-danger opacity-75" : "border-l-accent"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudentForProfile(s);
                                setProfileModalOpen(true);
                              }}
                              className="text-[17px] font-extrabold tracking-[-0.02em] text-light hover:text-light text-left min-h-[44px] inline-flex items-center"
                            >
                              {s.full_name}
                            </button>
                            <div className="text-xs text-light-muted mt-0.5 flex flex-wrap items-center gap-2">
                              <span className="tnum">Roll: {s.roll_no || "-"}</span>
                              <span>·</span>
                              <span>{s.batch_names?.length ? s.batch_names.join(", ") : s.batches?.name || "General"}</span>
                            </div>
                          </div>
                          {isArchived && (
                            <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-md bg-danger-soft text-danger">
                              Archived
                            </span>
                          )}
                        </div>

                        <div className="text-xs tnum text-light-muted flex flex-wrap items-center gap-2">
                          <span>Guardian: {s.guardian_phone || "-"}</span>
                          {s.whatsapp_opted_out && (
                            <span
                              title="Parent replied STOP on WhatsApp. Ask them to reply START to resume alerts."
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            >
                              WA Paused (STOP)
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-light/10 flex flex-wrap items-center gap-2">
                          {!isArchived ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentForProfile(s);
                                  setProfileModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 text-xs font-semibold rounded-md"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Profile</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentForTransfer(s);
                                  setTransferModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-surface-2 text-light-muted border border-light-muted/20 text-xs font-semibold rounded-md"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Transfer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openStudentBatches(s)}
                                className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-deep text-light border border-light/20 text-xs font-semibold rounded-md"
                                title="Add or remove this student from batches"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Batches</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveModalStudent(s)}
                                className="ml-auto inline-flex items-center gap-1 px-3 min-h-[44px] text-light-subtle hover:text-danger hover:bg-danger-soft/50 rounded-md border border-light/10"
                                aria-label={`Remove ${s.full_name}`}
                              >
                                <Archive className="w-4 h-4" />
                                <span>Remove</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreStudent(s)}
                              className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 text-xs font-semibold rounded-md"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Ledger Table */}
              <div className="hidden md:block panel overflow-hidden">
                <div className="overflow-x-auto max-h-[65vh]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="sticky top-0 z-10 border-b border-light/10 bg-surface-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      <tr>
                        <th
                          onClick={() => toggleStudentSort("roll_no")}
                          className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Roll</span>
                            {studentSortField === "roll_no" ? (
                              studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                            ) : (
                              <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                            )}
                          </div>
                        </th>
                        <th
                          onClick={() => toggleStudentSort("full_name")}
                          className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Student Name</span>
                            {studentSortField === "full_name" ? (
                              studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                            ) : (
                              <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                            )}
                          </div>
                        </th>
                        <th
                          onClick={() => toggleStudentSort("batch")}
                          className="py-3 px-4 cursor-pointer select-none group hover:text-light "
                        >
                          <div className="flex items-center gap-1.5">
                            <span>Batch</span>
                            {studentSortField === "batch" ? (
                              studentSortDir === "asc" ? <ArrowUp className="w-3 h-3 text-light" /> : <ArrowDown className="w-3 h-3 text-light" />
                            ) : (
                              <ArrowUpDown className="w-3 h-3 text-light-subtle group-hover:text-light-muted" />
                            )}
                          </div>
                        </th>
                        <th className="py-3 px-4">Guardian Contact</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light/10">
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-light-muted text-xs">
                            No students found matching your criteria.
                          </td>
                        </tr>
                      ) : (
                        students.map(s => {
                          const isArchived = Boolean(s.deleted_at);
                          return (
                            <tr
                              key={s.id}
                              className={`hover:bg-surface-2  ${isArchived ? "bg-deep/70 text-light-muted" : ""}`}
                            >
                              <td className="tnum px-4 py-3 text-[13px] text-light-muted">
                                {s.roll_no || "-"}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedStudentForProfile(s);
                                      setProfileModalOpen(true);
                                    }}
                                    className="font-semibold text-light hover:text-light text-left min-h-[44px] inline-flex items-center"
                                    title="View Student Profile & Ledger"
                                  >
                                    {s.full_name}
                                  </button>
                                  {isArchived && (
                                    <span className="text-[11px] uppercase font-semibold px-1.5 py-0.5 rounded-md bg-danger-soft text-danger">
                                      Archived
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-[13px] text-light">
                                {s.batch_names?.length ? s.batch_names.join(", ") : s.batches?.name || "General"}
                              </td>
                              <td className="tnum px-4 py-3 text-[13px] text-light-muted">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span>{s.guardian_phone}</span>
                                  {s.whatsapp_opted_out && (
                                    <span
                                      title="Parent replied STOP on WhatsApp. Ask them to reply START to resume alerts."
                                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap"
                                    >
                                      WA Paused (STOP)
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  {!isArchived ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedStudentForTransfer(s);
                                          setTransferModalOpen(true);
                                        }}
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2"
                                      >
                                        <ArrowRightLeft className="h-3.5 w-3.5 text-light-muted" />
                                        <span>Transfer</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openStudentBatches(s)}
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2"
                                        title="Add or remove this student from batches"
                                      >
                                        <Layers className="h-3.5 w-3.5 text-light-muted" />
                                        <span>Batches</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setArchiveModalStudent(s)}
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-light-muted hover:bg-danger-soft/50 hover:text-danger"
                                        title="Remove student (keeps academic and fee records)"
                                        aria-label={`Remove ${s.full_name}`}
                                      >
                                        <Archive className="h-4 w-4" />
                                        <span>Remove</span>
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleRestoreStudent(s)}
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-3 text-[13px] font-semibold text-light hover:bg-accent/15"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      <span>Restore</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pagination Controls */}
              {studentFilterTotal > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 panel text-xs text-light-muted">
                  <div className="tnum">
                    Showing{" "}
                    <span className="font-semibold text-light">
                      {((studentPage - 1) * STUDENTS_PER_PAGE) + 1}
                    </span>{" "}
                    to{" "}
                    <span className="font-semibold text-light">
                      {Math.min(studentPage * STUDENTS_PER_PAGE, studentFilterTotal)}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-light tnum">{studentFilterTotal}</span> students
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStudentPage(p => Math.max(1, p - 1))}
                      disabled={studentPage === 1}
                      className="px-3 min-h-[44px] rounded-md border border-light/20 bg-deep text-light hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>

                    <span className="px-3 py-1.5 rounded-md bg-surface-2 border border-light/10 tnum text-[11px] text-light tnum">
                      {studentPage} / {totalStudentPages}
                    </span>

                    <button
                      type="button"
                      onClick={() => setStudentPage(p => Math.min(totalStudentPages, p + 1))}
                      disabled={studentPage >= totalStudentPages}
                      className="px-3 min-h-[44px] rounded-md border border-light/20 bg-deep text-light hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 4: TEACHERS & STAFF MANAGEMENT                           */}
          {/* ============================================================ */}
          {activeTab === "teachers" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Teachers"
                title="Teachers"
                sentence="Faculty accounts scoped strictly to their assigned cohorts."
                actions={
                  <button
                    type="button"
                    onClick={() => setShowNewTeacherModal(true)}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add teacher</span>
                  </button>
                }
              />

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-3">
                {teachers.length === 0 ? (
                  <div className="panel py-8 text-center text-light-muted text-xs px-4">
                    No faculty members registered yet. Tap &quot;Add Teacher Account&quot; to create credentials.
                  </div>
                ) : (
                  teachers.map(t => (
                    <div
                      key={t.id}
                      className="bg-surface-1 border border-light/10 border-l-[3px] border-l-accent rounded-[12px] p-4 space-y-2.5"
                    >
                      <div className="text-base font-medium text-light">{t.full_name}</div>
                      <div className="text-xs tnum text-light-muted break-all">{t.email}</div>
                      <div className="text-xs tnum text-light-muted tnum">Phone: {t.phone || "-"}</div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            t.is_active === false ? "text-light-subtle" : "text-light"
                          }`}
                        >
                          {t.is_active === false ? "Deactivated" : "Active"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleTeacherActive(t)}
                          disabled={togglingTeacherId === t.id}
                          className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md disabled:opacity-50"
                        >
                          {togglingTeacherId === t.id
                            ? "Saving..."
                            : t.is_active === false
                            ? "Restore access"
                            : "Deactivate"}
                        </button>
                      </div>
                      <div className="pt-2 border-t border-light/10 space-y-2">
                        {t.assigned_batches?.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {t.assigned_batches.map(b => (
                              <span
                                key={b.id}
                                className="px-2 py-0.5 rounded-md bg-surface-2 text-light text-[11px] font-medium border border-light/10"
                              >
                                {b.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-light-subtle">No batches assigned yet</span>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={generatingTeacherLinkId === t.id}
                            onClick={() => handleCopyTeacherInviteLink(t, false)}
                            className="flex-1 min-h-[44px] px-2.5 rounded-md bg-deep border border-light/20 text-xs font-medium text-light inline-flex items-center justify-center gap-1"
                          >
                            <Link2 className="w-3.5 h-3.5 text-light" />
                            <span>Copy Invite Link</span>
                          </button>
                          <button
                            type="button"
                            disabled={generatingTeacherLinkId === t.id}
                            onClick={() => handleCopyTeacherInviteLink(t, true)}
                            className="flex-1 min-h-[44px] px-2.5 rounded-md bg-accent-soft border border-accent/20 text-xs font-medium text-light inline-flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Link</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block panel overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-surface-2 text-light-muted text-[11px] uppercase tracking-wider font-semibold border-b border-light/10">
                      <tr>
                        <th className="py-3 px-4">Faculty Name</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Contact Phone</th>
                        <th className="py-3 px-4">Assigned Cohorts</th>
                        <th className="py-3 px-4 text-center">Access</th>
                        <th className="py-3 px-4 text-right">Setup Invite</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light/10">
                      {teachers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-light-muted text-xs">
                            No faculty members registered yet. Click &quot;Add Teacher Account&quot; to create credentials.
                          </td>
                        </tr>
                      ) : (
                        teachers.map(t => (
                          <tr key={t.id} className="hover:bg-surface-2 ">
                            <td className="py-3 px-4 font-semibold text-light">{t.full_name}</td>
                            <td className="py-3 px-4 text-xs tnum text-light-muted">{t.email}</td>
                            <td className="py-3 px-4 text-xs tnum text-light-muted tnum">{t.phone || "-"}</td>
                            <td className="py-3 px-4 text-xs text-light">
                              {t.assigned_batches?.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {t.assigned_batches.map(b => (
                                    <span
                                      key={b.id}
                                      className="px-2 py-0.5 rounded-md bg-surface-2 text-light text-[11px] font-medium border border-light/10"
                                    >
                                      {b.name}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-light-subtle">No batches assigned yet</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="inline-flex flex-col items-center gap-1">
                                <span
                                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                                    t.is_active === false ? "text-light-subtle" : "text-light"
                                  }`}
                                >
                                  {t.is_active === false ? "Deactivated" : "Active"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleTeacherActive(t)}
                                  disabled={togglingTeacherId === t.id}
                                  className="px-2.5 min-h-[36px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-md text-[11px] font-medium disabled:opacity-50"
                                >
                                  {togglingTeacherId === t.id
                                    ? "Saving..."
                                    : t.is_active === false
                                    ? "Restore"
                                    : "Deactivate"}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={generatingTeacherLinkId === t.id}
                                  onClick={() => handleCopyTeacherInviteLink(t, false)}
                                  className="px-2.5 min-h-[38px] bg-deep hover:bg-surface-2 border border-light/20 rounded-md text-xs font-medium text-light inline-flex items-center gap-1"
                                >
                                  <Link2 className="w-3.5 h-3.5 text-light" />
                                  <span>Invite Link</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={generatingTeacherLinkId === t.id}
                                  onClick={() => handleCopyTeacherInviteLink(t, true)}
                                  className="px-2.5 min-h-[38px] bg-accent-soft hover:bg-accent hover:text-deep border border-accent/20 rounded-md text-xs font-medium text-light inline-flex items-center gap-1"
                                  title="Share invite link on WhatsApp"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 5: FEES & INVOICES LEDGER                                */}
          {/* ============================================================ */}
          {activeTab === "fees" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Fees"
                title="Fees"
                sentence="Issue tuition invoices, record cash or online payments, and print branded receipts."
                actions={
                  <>
                    <button
                      type="button"
                      onClick={openBulkInvoiceModal}
                      className="btn-secondary"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-light-muted" aria-hidden="true" />
                      <span>Bulk issue by batch</span>
                    </button>
                    <OriginMenu
                      label="Export fee records"
                      align="end"
                      items={[
                        {
                          label: "Unpaid defaulters (CSV)",
                          icon: Download,
                          onSelect: () => triggerDownload(`/api/fees/export?format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                        },
                        {
                          label: "Unpaid defaulters (Excel)",
                          icon: Download,
                          onSelect: () => triggerDownload(`/api/fees/export?format=xlsx${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                        },
                        {
                          label: "All invoices (CSV)",
                          icon: Download,
                          separatorBefore: true,
                          onSelect: () => triggerDownload(`/api/fees/export?scope=invoices&format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                        },
                        {
                          label: "Recorded payments (CSV)",
                          icon: Download,
                          onSelect: () => triggerDownload(`/api/fees/export?scope=payments&format=csv${feeFilterBatchId ? `&batch_id=${feeFilterBatchId}` : ""}`),
                        },
                        {
                          label: "GST summary (CSV)",
                          icon: Download,
                          separatorBefore: true,
                          onSelect: () => triggerDownload("/api/fees/gst-summary?format=csv"),
                        },
                      ]}
                      trigger={
                        <button
                          type="button"
                          className="btn-secondary"
                        >
                          <Download className="h-4 w-4 text-light-muted" aria-hidden="true" />
                          <span>Export</span>
                        </button>
                      }
                    />
                    <button
                      type="button"
                      onClick={openNewInvoiceModal}
                      className="btn-primary"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Issue fee invoice</span>
                    </button>
                  </>
                }
              />

              <UsageBanners
                trialState={trialState}
                isQuotaReached={isQuotaReached}
                usagePercentage={usagePercentage}
                effectiveLimit={effectiveLimit}
                messagesUsedThisMonth={messagesUsedThisMonth}
                onUpgrade={() => setShowPlanUpgradeModal(true)}
              />

              <FeePackagesPanel
                packages={feePackages}
                form={packageForm}
                onFormChange={setPackageForm}
                onSubmit={handleCreatePackage}
                onToggle={handleTogglePackage}
                saving={savingPackage}
                error={packageError}
                gstActive={gstActive}
                gstRate={gstRate}
              />

              {/* Filter Bar: Batch & Status */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-surface-1 p-3.5 rounded-lg border border-light/10">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-light-subtle" />
                    <label htmlFor="fee-filter-batch" className="text-xs text-light-muted font-medium">
                      Batch:
                    </label>
                    <select
                      id="fee-filter-batch"
                      value={feeFilterBatchId}
                      onChange={e => setFeeFilterBatchId(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">All Batches</option>
                      {batches.map(b => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="fee-filter-status" className="text-xs text-light-muted font-medium">
                      Status:
                    </label>
                    <select
                      id="fee-filter-status"
                      value={feeFilterStatus}
                      onChange={e => setFeeFilterStatus(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">All Statuses</option>
                      <option value="overdue">Overdue Only</option>
                      <option value="unpaid">Unpaid Only</option>
                      <option value="partial">Partially Paid</option>
                      <option value="paid">Fully Paid</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                <div className="text-xs text-light-muted tnum self-end sm:self-auto">
                  Showing <span className="text-light font-semibold">{filteredInvoices.length}</span> of {invoices.length} invoices
                </div>
              </div>

              {/* Cohort Financial Summary Banner (if batch filter active) */}
              {feeFilterBatchId && (
                <div className="p-4 bg-surface-2/70 border border-light/10 rounded-lg flex flex-wrap items-center justify-between text-xs gap-3">
                  <span className="font-semibold text-light flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Batch Ledger: {batches.find(b => b.id === feeFilterBatchId)?.name}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-5 tnum">
                    <span>
                      Due: <strong className="text-light">{formatCurrency(filteredFeeDuePaise)}</strong>
                    </span>
                    <span>
                      Paid: <strong className="text-light">{formatCurrency(filteredFeePaidPaise)}</strong>
                    </span>
                    <span>
                      Outstanding:{" "}
                      <strong className="text-light-muted">
                        {formatCurrency(Math.max(0, filteredFeeDuePaise - filteredFeePaidPaise))}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              <TablePager
                page={safeInvoicePage}
                pageSize={INVOICES_PER_PAGE}
                total={filteredInvoices.length}
                onChange={setInvoicePage}
                noun="invoices"
              />

              {/* Mobile Stacked Fee Cards (Attio 3px semantic left accent) */}
              <div className="md:hidden space-y-3">
                {filteredInvoices.length === 0 ? (
                  <div className="panel py-8 text-center text-light-muted text-xs">
                    No fee invoices found matching your filter criteria.
                  </div>
                ) : (
                  paginatedInvoices.map(inv => {
                    const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
                    const isPaid = inv.status === "paid";
                    const leftBorder = isPaid
                      ? "border-l-accent"
                      : inv.status === "partial"
                      ? "border-l-light-muted"
                      : "border-l-danger";
                    return (
                      <div
                        key={inv.id}
                        className={`bg-surface-1 border border-light/10 border-l-[3px] ${leftBorder} rounded-[12px] p-4 space-y-3`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="tnum text-xs font-semibold text-light-muted tnum">
                              #{inv.invoice_no}
                            </div>
                            <div className="text-base font-medium text-light mt-0.5">
                              {inv.student?.full_name}
                            </div>
                            <div className="text-[11px] text-light-muted">
                              {inv.student?.batches?.name || "General"} · {inv.title}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase shrink-0 ${
                              isPaid
                                ? "bg-accent-soft text-light"
                                : inv.status === "cancelled"
                                ? "bg-surface-2 text-light-subtle"
                                : inv.status === "partial"
                                ? "bg-surface-2 text-light-muted"
                                : "bg-danger-soft text-danger"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-light/10 text-xs">
                          <div>
                            <span className="text-light-subtle block text-[11px] uppercase">Amount Due</span>
                            <span className="tnum font-semibold text-light tnum">
                              {formatCurrency(inv.amount_due)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-light-subtle block text-[11px] uppercase">Paid</span>
                            <span className="tnum font-semibold text-light tnum">
                              {formatCurrency(inv.amount_paid)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-light-subtle uppercase tracking-wider">Fee status</span>
                          <span className={`font-semibold ${feeDeliveryStatus(inv).tone}`}>
                            {feeDeliveryStatus(inv).label}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-light/10 flex flex-wrap items-center gap-2">
                          {inv.status !== "paid" && inv.status !== "cancelled" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSendFeeReminder(inv)}
                                disabled={sendingReminderId === inv.id || isQuotaReached}
                                className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-accent-soft text-light border border-accent/20 disabled:opacity-40 text-xs font-medium rounded-md"
                              >
                                {isQuotaReached ? <Lock className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                                <span>{sendingReminderId === inv.id ? "Sending..." : "Reminder"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCollectModal(inv)}
                                className="px-3 min-h-[44px] btn-solid text-xs font-semibold rounded-lg"
                                title={
                                  inv.student?.guardian_phone && !isQuotaReached
                                    ? "Record payment and send WhatsApp receipt"
                                    : "Record payment"
                                }
                              >
                                {inv.student?.guardian_phone && !isQuotaReached
                                  ? "Collect & Send"
                                  : "Collect"}
                              </button>
                            </>
                          )}
                          {inv.status !== "cancelled" && Number(inv.amount_paid) === 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditInvoice(inv)}
                                className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md"
                                title="Edit the title, amount or due date"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelInvoice(inv)}
                                disabled={cancellingInvoiceId === inv.id}
                                className="px-3 min-h-[44px] bg-deep hover:bg-danger-soft text-danger border border-light/20 text-xs font-medium rounded-md disabled:opacity-50"
                                title="Cancel this invoice"
                              >
                                {cancellingInvoiceId === inv.id ? "Cancelling..." : "Cancel"}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setModalDocData(inv);
                              setModalDocType("invoice");
                              setReceiptModalOpen(true);
                            }}
                            className="ml-auto px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md"
                          >
                            Print Invoice
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Ledger Table */}
              <div className="panel hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
                    <thead className="border-b border-light/10 bg-surface-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3">Invoice #</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Amount due</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Paid</th>
                        <th className="whitespace-nowrap px-4 py-3 text-center">Status</th>
                        <th className="whitespace-nowrap px-4 py-3">Fee status</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light/10">
                      {filteredInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-12 text-center text-[13px] text-light-muted">
                            No fee invoices found matching your filter criteria.
                          </td>
                        </tr>
                      ) : (
                        paginatedInvoices.map((inv) => {
                          const balancePaise = Number(inv.amount_due) - Number(inv.amount_paid);
                          const isPaid = inv.status === "paid";
                          const printInvoice = () => {
                            setModalDocData(inv);
                            setModalDocType("invoice");
                            setReceiptModalOpen(true);
                          };
                          const moreItems = [];
                          if (inv.status !== "cancelled" && Number(inv.amount_paid) === 0) {
                            moreItems.push({
                              label: "Edit invoice",
                              onSelect: () => openEditInvoice(inv),
                            });
                            moreItems.push({
                              label: cancellingInvoiceId === inv.id ? "Cancelling..." : "Cancel invoice",
                              danger: true,
                              disabled: cancellingInvoiceId === inv.id,
                              onSelect: () => handleCancelInvoice(inv),
                            });
                          }
                          moreItems.push({
                            label: "Print invoice",
                            icon: FileText,
                            separatorBefore: moreItems.length > 0,
                            onSelect: printInvoice,
                          });
                          return (
                            <tr key={inv.id} className="align-middle hover:bg-surface-2/70">
                              <td className="tnum whitespace-nowrap px-4 py-4 text-[13px] font-semibold text-light">
                                {inv.invoice_no}
                              </td>
                              <td className="px-4 py-4">
                                <div className="text-[15px] font-semibold leading-snug text-light">
                                  {inv.student?.full_name}
                                </div>
                                <div className="mt-0.5 text-xs text-light-muted">
                                  {inv.student?.batches?.name || "General"}
                                </div>
                              </td>
                              <td className="max-w-[220px] px-4 py-4 text-[13px] leading-snug text-light-muted">
                                {inv.title}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-4 text-right font-semibold text-light">
                                {formatCurrency(inv.amount_due)}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-4 text-right font-semibold text-light">
                                {formatCurrency(inv.amount_paid)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-center">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${
                                    isPaid
                                      ? "bg-accent-soft text-accent"
                                      : inv.status === "cancelled"
                                      ? "bg-surface-2 text-light-subtle"
                                      : inv.status === "partial"
                                      ? "bg-surface-2 text-light-muted"
                                      : "bg-danger-soft text-danger"
                                  }`}
                                >
                                  {inv.status}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-xs font-medium">
                                <span className={feeDeliveryStatus(inv).tone}>
                                  {feeDeliveryStatus(inv).label}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {inv.status !== "paid" && inv.status !== "cancelled" && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleSendFeeReminder(inv)}
                                        disabled={sendingReminderId === inv.id || isQuotaReached}
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-medium text-light hover:bg-surface-2 disabled:opacity-40"
                                        title={isQuotaReached ? "WhatsApp quota reached" : "WhatsApp fee reminder to parent"}
                                      >
                                        {isQuotaReached ? <Lock className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5 text-light-muted" />}
                                        <span>{sendingReminderId === inv.id ? "Sending..." : "Reminder"}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openCollectModal(inv)}
                                        className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-transparent bg-light px-3.5 text-[13px] font-semibold text-deep hover:bg-light/90"
                                        title={
                                          inv.student?.guardian_phone && !isQuotaReached
                                            ? "Record payment and send WhatsApp receipt"
                                            : "Record payment"
                                        }
                                      >
                                        {inv.student?.guardian_phone && !isQuotaReached
                                          ? "Collect & Send"
                                          : "Collect"}
                                      </button>
                                    </>
                                  )}
                                  <OriginMenu
                                    label={`Invoice ${inv.invoice_no} actions`}
                                    align="end"
                                    items={moreItems}
                                    trigger={
                                      <button
                                        type="button"
                                        aria-label={`More actions for invoice ${inv.invoice_no}`}
                                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 px-2.5 text-light hover:bg-surface-2"
                                      >
                                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                      </button>
                                    }
                                  />
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent receipts, with reversal for a mistyped collection */}
              <div className="panel overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-light/10">
                  <div>
                    <h3 className="text-xs font-semibold text-light uppercase tracking-wider">
                      Recorded Receipts
                    </h3>
                    <p className="text-[11px] text-light-muted mt-0.5">
                      Reverse a receipt to correct a wrong amount or a wrong student
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchRecentPayments(paymentsPage)}
                    disabled={loadingPayments}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50 self-start sm:self-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingPayments ? "animate-spin text-light" : ""}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <TablePager
                  page={paymentsPage}
                  pageSize={PAYMENTS_PER_PAGE}
                  total={paymentsTotal}
                  onChange={setPaymentsPage}
                  noun="receipts"
                />

                {recentPayments.length === 0 ? (
                  <div className="py-8 text-center text-light-muted text-xs">
                    {loadingPayments ? "Loading receipts..." : "No payments recorded yet."}
                  </div>
                ) : (
                  <div className="divide-y divide-light/10">
                    {recentPayments.map(payment => (
                      <div
                        key={payment.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setModalDocData(payment);
                                setModalDocType("receipt");
                                setReceiptModalOpen(true);
                              }}
                              className="tnum text-xs font-semibold text-light underline-offset-4 hover:underline"
                            >
                              {payment.receipt_no}
                            </button>
                            <span className="text-[11px] font-semibold uppercase text-light-muted">
                              {formatPaymentModeLabel(payment.payment_mode)}
                            </span>
                          </div>
                          <div className="text-xs text-light mt-0.5 truncate">
                            {payment.student?.full_name || "Student"}
                            {payment.invoice?.invoice_no ? (
                              <span className="text-light-subtle"> · {payment.invoice.invoice_no}</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-light-subtle tnum">{formatDate(payment.payment_date)}</div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="tnum font-semibold text-light mr-1">
                            {formatCurrency(payment.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSendReceiptWhatsApp(payment)}
                            disabled={
                              sendingReceiptId === payment.id ||
                              !payment.student?.guardian_phone ||
                              isQuotaReached
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-3 text-xs font-semibold text-light hover:bg-accent hover:text-deep disabled:opacity-40"
                            title={
                              !payment.student?.guardian_phone
                                ? "No guardian phone saved"
                                : isQuotaReached
                                ? "Yearly credit allowance reached"
                                : "Send payment receipt on WhatsApp"
                            }
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{sendingReceiptId === payment.id ? "Sending..." : "Send Receipt"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReversePayment(payment)}
                            disabled={reversingPaymentId === payment.id}
                            className="px-3 min-h-[44px] bg-deep hover:bg-danger-soft text-danger border border-light/20 text-xs font-medium rounded-md disabled:opacity-50"
                            title="Delete this receipt and recompute the invoice balance"
                          >
                            {reversingPaymentId === payment.id ? "Reversing..." : "Reverse"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB: ATTENDANCE TRENDS & RETENTION INTELLIGENCE              */}
          {/* ============================================================ */}
          {activeTab === "analytics" && (
            <AttendanceAnalyticsView batches={batches.filter(b => !b.deleted_at)} />
          )}

          {/* ============================================================ */}
          {/* TAB 6: WHATSAPP DISPATCH OUTBOX & USAGE METER                */}
          {/* ============================================================ */}
          {activeTab === "messages" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Messages"
                title="Messages"
                sentence="Track WhatsApp delivery jobs, manage utility templates, and monitor your yearly credit allowance."
              />

              {/* Yearly Credit Governance Meter */}
              <div className="p-5 sm:p-6 panel space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-md bg-accent-soft text-light border border-accent/20 flex items-center justify-center shrink-0">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                        Yearly WhatsApp Credits &amp; Usage
                      </h2>
                      <p className="text-xs text-light-muted">
                        Tier:{" "}
                        <span className="capitalize font-semibold text-light">
                          {institute?.plan_tier || "Starter"} Plan
                        </span>
                        {institute?.msg_limit_override !== null && institute?.msg_limit_override !== undefined && (
                          <span className="text-light-subtle ml-1">(Custom cap)</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="sm:text-right">
                      <div className="tnum text-sm font-semibold text-light tnum">
                        {messagesUsedThisMonth.toLocaleString()} /{" "}
                        {effectiveLimit === 0 ? "0 credits (Paused)" : `${effectiveLimit.toLocaleString()} credits`}
                      </div>
                      <div className="text-[11px] text-light-muted tnum">
                        {effectiveLimit > 0 ? `${usagePercentage}% utilized this cycle` : "Outbound messaging paused"}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPlanUpgradeModal(true)}
                      className="px-3.5 min-h-[44px] bg-light hover:bg-light/90 text-deep text-xs font-semibold rounded-md inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-deep/70" />
                      <span>Request More Credits</span>
                    </button>
                  </div>
                </div>

                {effectiveLimit > 0 && (
                  <div className="w-full bg-surface-2 rounded-full h-2 overflow-hidden border border-light/10">
                    <div
                      className={`h-full w-full origin-left transition-transform duration-300 ${usageBarColor}`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, usagePercentage / 100))})` }}
                    />
                  </div>
                )}

                {usagePercentage >= 80 && (
                  <div
                    className={`p-3.5 rounded-md border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isQuotaReached
                        ? "bg-danger-soft/50 border-danger/25 text-danger"
                        : "bg-surface-2/60 border-light-muted/25 text-light-muted"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {isQuotaReached
                          ? "You have reached your yearly WhatsApp credit limit. Outbound notifications are temporarily paused."
                          : `You have used ${usagePercentage}% of your yearly credit allowance (${Math.max(
                              0,
                              effectiveLimit - messagesUsedThisMonth
                            ).toLocaleString("en-IN")} credits left). Request extra credits to avoid disruption.`}
                      </span>
                    </div>
                    <a
                      href={`mailto:${supportEmail}?subject=WhatsApp Allowance Request - ${institute?.name}`}
                      className="underline font-semibold hover:opacity-80 text-xs shrink-0"
                    >
                      Contact Account Manager
                    </a>
                  </div>
                )}
              </div>

              {/* Outbox Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-light/10">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">Messages</p><h2 className="mt-1 text-[34px] font-extrabold leading-[1.04] tracking-[-0.03em] text-light sm:text-[52px]">Messages</h2>
                  <p className="mt-1 text-sm leading-relaxed text-light-muted">
                    Auditable dispatch log of marks updates, absence alerts, and fee reminders
                  </p>
                </div>
                <span className="text-xs text-light-muted">
                  Announcements are paused. Only utility templates are available.
                </span>
              </div>

              <TablePager
                page={safeJobPage}
                pageSize={JOBS_PER_PAGE}
                total={messageJobs.length}
                onChange={setJobPage}
                noun="messages"
              />

              {/* Mobile Outbox Cards */}
              <div className="md:hidden space-y-3">
                {messageJobs.length === 0 ? (
                  <div className="panel py-8 text-center text-light-muted text-xs">
                    No WhatsApp message jobs recorded yet.
                  </div>
                ) : (
                  paginatedJobs.map(job => (
                    <div
                      key={job.id}
                      className="bg-surface-1 border border-light/10 border-l-[3px] border-l-accent rounded-[10px] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="tnum min-w-0 truncate text-xs font-semibold text-light">
                          {job.template_key}
                        </span>
                        <span className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-accent-soft text-light">
                          {job.status}
                        </span>
                      </div>
                      {job.kind === "broadcast" && job.body ? (
                        <p className="truncate text-[11px] text-light-muted">{job.body}</p>
                      ) : null}
                      <div className="flex items-center justify-between text-xs text-light-muted tnum">
                        <span>{formatDate(job.created_at)}</span>
                        <span>
                          <strong className="text-light">{job.success_count}</strong> /{" "}
                          <strong className="text-danger">{job.failed_count}</strong> ({job.total_count})
                        </span>
                      </div>
                      <div className="text-xs text-light-muted">
                        Dispatched by: <span className="text-light font-medium">{job.creator?.full_name || "Admin"}</span>
                      </div>
                      {job.failed_count > 0 && job.can_retry !== false && (
                        <button
                          type="button"
                          onClick={() => handleRetryJob(job)}
                          disabled={retryingJobId === job.id}
                          className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-light" />
                          <span>{retryingJobId === job.id ? "Retrying..." : `Retry ${job.failed_count} failed`}</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Outbox Table */}
              <div className="hidden md:block panel overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-surface-2 text-light-muted text-[11px] uppercase tracking-wider font-semibold border-b border-light/10">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Template</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-center">Success / Failed</th>
                        <th className="py-3 px-4">Dispatched By</th>
                        <th className="py-3 px-4 text-right">Recovery</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light/10">
                      {messageJobs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-light-muted text-xs">
                            No WhatsApp message jobs recorded yet.
                          </td>
                        </tr>
                      ) : (
                        paginatedJobs.map(job => (
                          <tr key={job.id} className="hover:bg-surface-2">
                            <td className="py-3 px-4 text-xs tnum text-light-muted tnum">
                              {formatDate(job.created_at)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="tnum text-xs font-semibold text-light">
                                {job.template_key}
                              </div>
                              {job.kind === "broadcast" && job.body ? (
                                <div className="mt-0.5 max-w-[260px] truncate text-[11px] text-light-muted">
                                  {job.body}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-accent-soft text-light">
                                {job.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center tnum text-xs">
                              <span className="text-light font-semibold">{job.success_count}</span>
                              {" / "}
                              <span className="text-danger font-semibold">{job.failed_count}</span>
                              <span className="text-light-subtle"> ({job.total_count} total)</span>
                            </td>
                            <td className="py-3 px-4 text-xs text-light">
                              {job.creator?.full_name || "Admin"}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {job.failed_count > 0 && job.can_retry !== false ? (
                                <button
                                  type="button"
                                  onClick={() => handleRetryJob(job)}
                                  disabled={retryingJobId === job.id}
                                  className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-medium rounded-md inline-flex items-center gap-1 disabled:opacity-50"
                                  title="Re-send only the failed recipients"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-light" />
                                  <span>{retryingJobId === job.id ? "Retrying..." : `Retry ${job.failed_count}`}</span>
                                </button>
                              ) : job.failed_count > 0 ? (
                                <span className="text-[11px] text-danger">Partial broadcast</span>
                              ) : (
                                <span className="text-[11px] text-light-subtle">All delivered</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 7: INSTITUTE SETTINGS & 2-SLOT BRANDING                  */}
          {/* ============================================================ */}
          {activeTab === "settings" && (
            <div className="space-y-6 fade-in">
              <PageHeader
                eyebrow="Settings"
                title="Settings"
                sentence="Manage campus particulars, 2-slot letterhead branding, fee autopilot, account security, and WhatsApp connectivity."
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Column 1: Basic Info & Automations */}
                <div className="space-y-6">
                  {/* Card 1: Basic Info */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                      <School className="w-4 h-4 text-light" />
                      <span>Basic Campus Information</span>
                    </h3>

                    <form onSubmit={handleSaveSettings} className="space-y-4">
                      <div>
                        <label htmlFor="settings-institute-name" className="block text-xs font-medium text-light-muted mb-1">
                          Institute Display Name
                        </label>
                        <input
                          id="settings-institute-name"
                          type="text"
                          value={settingsForm.name}
                          onChange={e => setSettingsForm({ ...settingsForm, name: e.target.value })}
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="settings-contact-phone" className="block text-xs font-medium text-light-muted mb-1">
                            Contact Phone
                          </label>
                          <input
                            id="settings-contact-phone"
                            type="text"
                            value={settingsForm.contact_phone}
                            onChange={e => setSettingsForm({ ...settingsForm, contact_phone: e.target.value })}
                            placeholder="+91 9876543210"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-campus-address" className="block text-xs font-medium text-light-muted mb-1">
                            Campus Address
                          </label>
                          <input
                            id="settings-campus-address"
                            type="text"
                            value={settingsForm.address}
                            onChange={e => setSettingsForm({ ...settingsForm, address: e.target.value })}
                            placeholder="MG Road, City"
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="settings-invoice-prefix" className="block text-xs font-medium text-light-muted mb-1">
                            Invoice Prefix
                          </label>
                          <input
                            id="settings-invoice-prefix"
                            type="text"
                            value={settingsForm.invoice_prefix}
                            onChange={e => setSettingsForm({ ...settingsForm, invoice_prefix: e.target.value.toUpperCase() })}
                            className={`${INPUT_CLASS} tnum`}
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-receipt-prefix" className="block text-xs font-medium text-light-muted mb-1">
                            Receipt Prefix
                          </label>
                          <input
                            id="settings-receipt-prefix"
                            type="text"
                            value={settingsForm.receipt_prefix}
                            onChange={e => setSettingsForm({ ...settingsForm, receipt_prefix: e.target.value.toUpperCase() })}
                            className={`${INPUT_CLASS} tnum`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="settings-gstin" className="block text-xs font-medium text-light-muted mb-1">
                            GSTIN
                          </label>
                          <input
                            id="settings-gstin"
                            type="text"
                            maxLength={15}
                            value={settingsForm.gstin}
                            onChange={e => setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })}
                            placeholder="27AABCU9603R1ZM"
                            className={`${INPUT_CLASS} tnum`}
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-gst-rate" className="block text-xs font-medium text-light-muted mb-1">
                            GST Rate (%)
                          </label>
                          <input
                            id="settings-gst-rate"
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={settingsForm.gst_rate_percent}
                            onChange={e => setSettingsForm({ ...settingsForm, gst_rate_percent: e.target.value })}
                            className={`${INPUT_CLASS} tnum`}
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-light-muted leading-snug">
                        Add a GSTIN and every invoice adds GST at this rate automatically. Leave it blank and invoices carry no tax line at all.
                      </p>

                      <button
                        type="submit"
                        disabled={isSavingSettings}
                        className="w-full min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep font-semibold rounded-md text-xs"
                      >
                        {isSavingSettings ? "Saving Info..." : "Save Campus Details"}
                      </button>
                    </form>
                  </div>

                  {/* Card: Account security & full data export */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-light" />
                      <span>Account &amp; Security</span>
                    </h3>

                    <form onSubmit={handleChangePassword} className="space-y-3">
                      <div>
                        <label htmlFor="settings-current-password" className="block text-xs font-medium text-light-muted mb-1">
                          Current Password
                        </label>
                        <input
                          id="settings-current-password"
                          type="password"
                          autoComplete="current-password"
                          value={passwordForm.current_password}
                          onChange={e => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                          className={INPUT_CLASS}
                          required
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="settings-new-password" className="block text-xs font-medium text-light-muted mb-1">
                            New Password
                          </label>
                          <input
                            id="settings-new-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={passwordForm.new_password}
                            onChange={e => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                            className={INPUT_CLASS}
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-confirm-password" className="block text-xs font-medium text-light-muted mb-1">
                            Confirm New Password
                          </label>
                          <input
                            id="settings-confirm-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={passwordForm.confirm_password}
                            onChange={e => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                            className={INPUT_CLASS}
                            required
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light font-semibold rounded-md text-xs border border-light/20 disabled:opacity-50"
                      >
                        {changingPassword ? "Updating..." : "Update Password"}
                      </button>

                      <p className="text-[11px] text-light-subtle">
                        Forgot it entirely? Sign out and use{" "}
                        <a href="/forgot-password" className="underline font-medium text-light-muted hover:text-light">
                          the reset link
                        </a>{" "}
                        on the login screen.
                      </p>
                    </form>

                    <div className="border-t border-light/10 pt-4 space-y-2">
                      <div className="text-xs font-semibold text-light">Full data export</div>
                      <p className="text-[11px] text-light-muted leading-relaxed">
                        One workbook with students, batches, staff, invoices, receipts, dispatch history and activity. Use it for an offline backup or when closing the account.
                      </p>
                      <a
                        href="/api/institutes/export"
                        download
                        className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-surface-1 hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20"
                      >
                        <Download className="w-3.5 h-3.5 text-light" />
                        <span>Download all institute data</span>
                      </a>
                    </div>
                  </div>

                  {/* Setup checklist recovery: dismissal is not permanent */}
                  <div className="panel p-5 sm:p-6 space-y-3">
                    <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-light" />
                      <span>Setup Checklist</span>
                    </h3>
                    <p className="text-xs text-light-muted leading-relaxed">
                      {institute?.onboarding_dismissed_at
                        ? "The guided setup path is hidden. Bring it back to finish branding, WhatsApp verification, batches, students and invoicing."
                        : "The guided setup path is currently visible on Overview."}
                    </p>
                    <button
                      type="button"
                      onClick={handleRestoreChecklist}
                      disabled={restoringChecklist}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-light" />
                      <span>{restoringChecklist ? "Restoring..." : "Show setup checklist"}</span>
                    </button>
                  </div>

                  {/* Card 2: Automations (Fee Reminder Autopilot) */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-light" />
                        <h3 className="text-xs font-semibold text-light uppercase tracking-wider">
                          Fee Reminder Autopilot
                        </h3>
                      </div>

                      <ToggleSquash
                        checked={feeAutopilot}
                        onChange={handleToggleAutopilot}
                        disabled={isUpdatingAutopilot}
                        label="Fee reminder autopilot"
                      />
                    </div>

                    <p className="text-xs text-light-muted leading-relaxed">
                      Automatically dispatches WhatsApp fee reminders to guardians{" "}
                      <strong className="text-light">7 days before</strong>,{" "}
                      <strong className="text-light">2 days before</strong>, and{" "}
                      <strong className="text-light">on the due date</strong> at 12:00 PM IST.
                    </p>

                    <div className="p-3 bg-deep rounded-md border border-light/10 text-xs text-light-muted flex items-center gap-2">
                      <CheckCircle2 className={`w-4 h-4 shrink-0 ${feeAutopilot ? "text-light" : "text-light-subtle"}`} />
                      <span>
                        {feeAutopilot
                          ? "Autopilot Active: Scheduled daily at 12:00 PM IST."
                          : "Autopilot Paused: Manual 'Reminder' dispatch only."}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Column 2: 2-Slot White-Label Branding & WhatsApp Health */}
                <div className="space-y-6">
                  {/* Card 3: 2-Slot White-Label Branding */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                      <Palette className="w-4 h-4 text-light" />
                      <span>2-Slot White-Label Stationery</span>
                    </h3>
                    <p className="text-xs text-light-muted leading-relaxed">
                      Configure your official crest logo and primary accent ink. Both propagate automatically to A4 fee receipts, academic report cards, and your public admission page.
                    </p>

                    {/* Live Letterhead Preview */}
                    <div className="p-3.5 bg-deep border border-light/10 rounded-md">
                      <div className="text-[11px] uppercase tracking-[0.12em] text-light-subtle mb-2">
                        Live Letterhead Preview
                      </div>
                      <div
                        className="sheet-scope rounded border border-black/10 border-t-4 bg-white p-3.5 text-[#0B0F0F] flex items-center justify-between gap-3"
                        style={{ borderTopColor: bannerColor }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {logoPreview ? (
                            <img
                              src={logoPreview}
                              alt="Institute Crest Preview"
                              className="h-9 w-9 object-contain rounded border border-black/10 bg-white p-0.5 shrink-0"
                            />
                          ) : (
                            <div
                              className="h-9 w-9 rounded flex items-center justify-center font-extrabold tracking-[-0.02em] text-base shrink-0"
                              style={{ backgroundColor: bannerColor, color: getContrastInk(bannerColor) }}
                            >
                              {(settingsForm.name || institute?.name || "I")[0].toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-sm font-extrabold tracking-[-0.02em] text-[#0B0F0F]">
                              {settingsForm.name || institute?.name || "Your Institute Name"}
                            </div>
                            <div className="truncate text-[11px] text-[#4B5350]">
                              {settingsForm.address || "Campus Stationery Header"}
                            </div>
                          </div>
                        </div>
                        <span
                          className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em]"
                          style={{ backgroundColor: bannerColor, color: getContrastInk(bannerColor) }}
                        >
                          Receipt
                        </span>
                      </div>
                    </div>

                    <form onSubmit={handleSaveBranding} className="space-y-4">
                      {/* Slot 1: Logo Dropzone & Preview */}
                      <div>
                        <label htmlFor="logo-upload" className="block text-xs font-medium text-light-muted mb-1.5">
                          Slot 1: Institute Crest / Logo
                        </label>
                        <div className="flex items-center gap-4">
                          <div
                            className="w-16 h-16 rounded-md border-2 border-dashed flex items-center justify-center overflow-hidden bg-deep shrink-0"
                            style={{ borderColor: bannerColor }}
                          >
                            {logoPreview ? (
                              <img src={logoPreview} alt="Logo" className="w-full h-full object-contain p-1" />
                            ) : (
                              <ImageIcon className="w-6 h-6 text-light-subtle" />
                            )}
                          </div>

                          <div className="flex-1">
                            <input
                              type="file"
                              id="logo-upload"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml"
                              onChange={handleLogoSelect}
                              className="hidden"
                            />
                            <label
                              htmlFor="logo-upload"
                              className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 cursor-pointer"
                            >
                              <UploadCloud className="w-3.5 h-3.5 text-light" />
                              <span>Select Logo Image</span>
                            </label>
                            <p className="text-[11px] text-light-subtle mt-1">PNG, JPG, WebP or SVG up to 2MB</p>
                          </div>
                        </div>
                      </div>

                      {/* Slot 2: Brand Accent Color */}
                      <div>
                        <label htmlFor="settings-banner-color-hex" className="block text-xs font-medium text-light-muted mb-1.5">
                          Slot 2: Primary Accent Ink
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            type="color"
                            aria-label="Pick primary accent color"
                            value={bannerColor}
                            onChange={e => setBannerColor(e.target.value)}
                            className="w-11 h-11 rounded-md bg-transparent border border-light/10 cursor-pointer p-0.5"
                          />
                          <input
                            id="settings-banner-color-hex"
                            type="text"
                            value={bannerColor}
                            onChange={e => setBannerColor(e.target.value)}
                            placeholder="#21CF44"
                            className="field !w-32 tnum uppercase"
                          />
                          <span className="text-xs text-light-muted">
                            Used on letterhead rules &amp; official badges
                          </span>
                        </div>
                      </div>

                      {brandingSuccess && (
                        <div className="p-3 bg-accent-soft border border-accent/20 rounded-md text-xs text-light flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{brandingSuccess}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSavingBranding}
                        className="w-full min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep font-semibold rounded-md text-xs"
                      >
                        {isSavingBranding ? "Uploading & Applying..." : "Save Institute Branding"}
                      </button>
                    </form>
                  </div>

                  {/* Card 4: WhatsApp Connection Governance & Test Tool */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-light" />
                        <span>WhatsApp Dispatch Service</span>
                      </h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-accent-soft text-light font-semibold border border-accent/20">
                        Managed Service
                      </span>
                    </div>

                    <p className="text-xs text-light-muted leading-relaxed">
                      Your dedicated WhatsApp Business channel, template approvals, and delivery routing are provisioned and managed for you automatically.
                    </p>

                    <button
                      type="button"
                      onClick={() => setShowTemplateEditorModal(true)}
                      className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-light text-xs font-semibold rounded-md border border-light/20 flex items-center justify-center gap-1.5"
                    >
                      <Sliders className="w-3.5 h-3.5 text-light" />
                      <span>Customize Message Phrasing &amp; Dynamic Tags</span>
                    </button>

                    <div className="border-t border-light/10 pt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={
                            institute?.whatsapp_verified_at
                              ? "font-semibold text-light"
                              : "font-semibold text-light-muted"
                          }
                        >
                          {institute?.whatsapp_verified_at
                            ? "Delivery verified"
                            : "Not verified yet"}
                        </span>
                        {institute?.whatsapp_verified_at && (
                          <button
                            type="button"
                            onClick={handleReverifyWhatsApp}
                            disabled={reverifyingWhatsApp}
                            className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-md text-[11px] font-semibold disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{reverifyingWhatsApp ? "Resetting..." : "Re-verify"}</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="test-whatsapp-phone" className="text-xs font-semibold text-light">
                          Test WhatsApp Connection
                        </label>
                        <span className="text-[11px] tnum text-light-subtle">Live API Ping</span>
                      </div>

                      <form onSubmit={handleTestWhatsApp} className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="test-whatsapp-phone"
                          type="text"
                          aria-label="Test WhatsApp phone number"
                          placeholder="e.g. 919876543210"
                          value={testPhone}
                          onChange={e => setTestPhone(e.target.value)}
                          className={`${INPUT_CLASS} tnum flex-1`}
                        />
                        <button
                          type="submit"
                          disabled={testingConnection}
                          className="px-4 min-h-[44px] bg-light hover:bg-light/90 text-deep text-xs font-semibold rounded-md disabled:opacity-50 shrink-0"
                        >
                          {testingConnection ? "Pinging..." : "Send Test Ping"}
                        </button>
                      </form>

                      {testResult && (
                        <div
                          className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
                            testResult.success
                              ? "bg-accent-soft border-accent/20 text-light"
                              : "bg-danger-soft border-danger/25 text-danger"
                          }`}
                        >
                          {testResult.success ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold">
                              {testResult.success ? "WhatsApp Channel is Healthy" : "Connection Test Failed"}
                            </div>
                            <div className="text-[11px] opacity-90 mt-0.5">
                              {testResult.message || testResult.error}
                            </div>
                            {testResult.messageId && (
                              <div className="text-[11px] tnum text-light-muted mt-1 break-all">
                                Msg ID: {testResult.messageId}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card 5: WhatsApp Template Approval Monitor */}
                  <div className="panel p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-light" />
                        <span>WhatsApp Template Approvals</span>
                      </h3>
                      <button
                        type="button"
                        onClick={fetchWaTemplates}
                        disabled={loadingWaTemplates}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingWaTemplates ? "animate-spin text-light" : ""}`} />
                        <span>{loadingWaTemplates ? "Checking..." : "Refresh"}</span>
                      </button>
                    </div>

                    <p className="text-xs text-light-muted leading-relaxed">
                      Approved utility templates ready for parent notifications across attendance, marks and fees.
                    </p>

                    {!waTemplatesFetched && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={fetchWaTemplates}
                          disabled={loadingWaTemplates}
                          className="w-full min-h-[44px] bg-deep hover:bg-surface-2 text-xs text-light font-semibold rounded-md border border-light/20"
                        >
                          {loadingWaTemplates ? "Checking Template Status..." : "Check Approved Templates"}
                        </button>
                      </div>
                    )}

                    {waTemplatesFetched && (
                      <div className="border-t border-light/10 pt-3 space-y-2">
                        {waTemplates.length === 0 ? (
                          <div className="p-3 bg-deep rounded-md text-xs text-light-muted border border-light/10 text-center">
                            WhatsApp service is awaiting setup by your account manager.
                          </div>
                        ) : (
                          <div className="divide-y divide-light/10 max-h-56 overflow-y-auto">
                            {waTemplates.map((tmpl, idx) => {
                              const isApproved = tmpl.status === "APPROVED";
                              const isPending = tmpl.status === "PENDING";
                              return (
                                <div key={idx} className="py-2.5 flex items-center justify-between text-xs gap-2">
                                  <div className="min-w-0">
                                    <div className="tnum text-light font-semibold truncate">{tmpl.name}</div>
                                    <div className="text-[11px] text-light-subtle uppercase tnum">
                                      {tmpl.category || "UTILITY"} · {tmpl.language || "en"}
                                    </div>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider shrink-0 ${
                                      isApproved
                                        ? "bg-accent-soft text-light border border-accent/20"
                                        : isPending
                                        ? "bg-surface-2 text-light-muted border border-light-muted/25"
                                        : "bg-danger-soft text-danger border border-danger/25"
                                    }`}
                                  >
                                    {tmpl.status}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card 6: Activity trail */}
                  <div className="panel p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-light uppercase tracking-wider flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-light" />
                        <span>Recent Activity</span>
                      </h3>
                      <button
                        type="button"
                        onClick={fetchAuditLogs}
                        disabled={loadingAudit}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md bg-deep hover:bg-surface-2 text-light text-xs font-medium border border-light/20 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? "animate-spin text-light" : ""}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    <p className="text-xs text-light-muted leading-relaxed">
                      Who changed what: invoices, receipts, staff access, attendance and imports.
                    </p>

                    {auditLogs.length === 0 ? (
                      <div className="p-3 bg-deep rounded-md text-xs text-light-muted border border-light/10 text-center">
                        {loadingAudit ? "Loading activity..." : "No activity recorded yet."}
                      </div>
                    ) : (
                      <div className="divide-y divide-light/10 max-h-72 overflow-y-auto">
                        {auditLogs.map(log => (
                          <div key={log.id} className="py-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <span className="tnum text-[11px] font-semibold text-light break-all">
                                {log.action}
                              </span>
                              <span className="text-[11px] text-light-subtle tnum shrink-0">
                                {formatDate(log.created_at)}
                              </span>
                            </div>
                            <div className="text-light mt-0.5 break-words">
                              {log.entity_name || log.entity_type || "Record"}
                            </div>
                            <div className="text-[11px] text-light-subtle break-all">
                              {log.actor_email || "system"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
    </PortalShell>

      {/* --- MODALS --- */}

      {/* Modal: Edit an unpaid invoice */}
      {editInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-invoice-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditInvoice(null);
          }}
        >
          <div className="bg-surface-1 border border-light/10 rounded-[10px] w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="edit-invoice-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                  Edit Invoice
                </h3>
                <p className="text-xs text-light-muted mt-0.5 tnum">{editInvoice.invoice_no}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditInvoice(null)}
                aria-label="Close edit invoice dialog"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md text-light-subtle hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateInvoice} className="space-y-3">
              <div>
                <label htmlFor="edit-invoice-title" className="block text-xs font-medium text-light-muted mb-1">
                  Description
                </label>
                <input
                  id="edit-invoice-title"
                  type="text"
                  value={editInvoiceForm.title}
                  onChange={(e) => setEditInvoiceForm({ ...editInvoiceForm, title: e.target.value })}
                  className={INPUT_CLASS}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-invoice-amount" className="block text-xs font-medium text-light-muted mb-1">
                    Amount (INR)
                  </label>
                  <input
                    id="edit-invoice-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    inputMode="decimal"
                    value={editInvoiceForm.amount_due}
                    onChange={(e) => setEditInvoiceForm({ ...editInvoiceForm, amount_due: e.target.value })}
                    className={`${INPUT_CLASS} tnum`}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="edit-invoice-due" className="block text-xs font-medium text-light-muted mb-1">
                    Due Date
                  </label>
                  <input
                    id="edit-invoice-due"
                    type="date"
                    value={editInvoiceForm.due_date}
                    onChange={(e) => setEditInvoiceForm({ ...editInvoiceForm, due_date: e.target.value })}
                    className={INPUT_CLASS}
                    required
                  />
                </div>
              </div>

              <p className="text-[11px] text-light-subtle">
                Only invoices with no recorded payment can be edited. Reverse a receipt first if money has already been collected.
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditInvoice(null)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 text-xs font-semibold rounded-md"
                >
                  Keep as is
                </button>
                <button
                  type="submit"
                  disabled={savingInvoiceEdit}
                  className="flex-1 min-h-[44px] btn-solid text-xs font-semibold rounded-md disabled:opacity-50"
                >
                  {savingInvoiceEdit ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Archive Student */}
      {archiveModalStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-student-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 shadow-modal">
            <div className="w-11 h-11 rounded-md bg-surface-2 text-light-muted flex items-center justify-center border border-light-muted/25">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h3 id="archive-student-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Archive {archiveModalStudent.full_name}?
              </h3>
              <p className="text-xs text-light-muted mt-1 leading-relaxed">
                This student will be hidden from daily attendance and test lists.{" "}
                <strong className="text-light">No data will be lost</strong>: historical marks, attendance percentages, and fee payment audits are permanently preserved and can be restored at any time.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setArchiveModalStudent(null)}
                className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <HoldToConfirm
                onConfirm={() => handleArchiveStudent(archiveModalStudent)}
                className="flex-1"
              >
                Hold to archive student
              </HoldToConfirm>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Archive Batch */}
      {archiveModalBatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-batch-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 shadow-modal">
            <div className="w-11 h-11 rounded-md bg-surface-2 text-light-muted flex items-center justify-center border border-light-muted/25">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h3 id="archive-batch-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Archive Batch &quot;{archiveModalBatch.name}&quot;?
              </h3>
              <p className="text-xs text-light-muted mt-1 leading-relaxed">
                This cohort will be hidden from teacher dashboards. All past attendance sessions, assessments, and enrolled student histories will remain intact and restorable.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setArchiveModalBatch(null)}
                className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <HoldToConfirm
                onConfirm={() => handleArchiveBatch(archiveModalBatch)}
                className="flex-1"
              >
                Hold to archive batch
              </HoldToConfirm>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create Batch */}
      {showNewBatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-batch-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 shadow-modal">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 id="create-batch-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Create New Batch
              </h3>
              <button
                type="button"
                onClick={() => setShowNewBatchModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBatch} className="space-y-3">
              <div>
                <label htmlFor="new-batch-name" className="block text-xs font-medium text-light-muted mb-1">
                  Batch Name
                </label>
                <input
                  id="new-batch-name"
                  type="text"
                  required
                  placeholder="e.g. Class 10 - Batch A (Morning)"
                  value={newBatchName}
                  onChange={e => setNewBatchName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="new-batch-year" className="block text-xs font-medium text-light-muted mb-1">
                  Academic Year
                </label>
                <input
                  id="new-batch-year"
                  type="text"
                  value={newBatchYear}
                  onChange={e => setNewBatchYear(e.target.value)}
                  className={`${INPUT_CLASS} tnum`}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewBatchModal(false)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBatch}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {creatingBatch ? "Creating..." : "Create Batch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RolloverPlanModal
        open={showRolloverModal}
        preview={rolloverPreview}
        loadingPreview={loadingRolloverPreview}
        plan={rolloverPlan}
        year={rolloverYear}
        onYearChange={setRolloverYear}
        onRename={renameRolloverBatch}
        onToggleStudent={toggleRolloverStudent}
        moveStudents={rolloverMoveStudents}
        onMoveStudentsChange={setRolloverMoveStudents}
        archivePrevious={rolloverArchivePrevious}
        onArchivePreviousChange={setRolloverArchivePrevious}
        deactivateLeavers={rolloverDeactivateLeavers}
        onDeactivateLeaversChange={setRolloverDeactivateLeavers}
        error={rolloverError}
        submitting={rollingOver}
        onSubmit={handleRolloverYear}
        onClose={() => setShowRolloverModal(false)}
      />

      <BatchMembersModal
        batch={batchMembersModal}
        rows={batchMemberRows}
        loading={batchMemberLoading}
        search={batchMemberSearch}
        onSearchChange={setBatchMemberSearch}
        onSearchSubmit={(overrideQuery) =>
          loadBatchMembers(
            batchMembersModal,
            typeof overrideQuery === "string" ? overrideQuery : batchMemberSearch
          )
        }
        toAdd={batchMemberToAdd}
        onToAddChange={setBatchMemberToAdd}
        onAdd={handleAddBatchMember}
        onRemove={handleRemoveBatchMember}
        options={studentOptions}
        onClose={() => setBatchMembersModal(null)}
      />

      {/* Modal: Enroll Student */}
      {showNewStudentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="enroll-student-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
        >
          <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 id="enroll-student-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Enroll New Student
              </h3>
              <button
                type="button"
                onClick={() => setShowNewStudentModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateStudent} className="space-y-3">
              <div>
                <span id="new-student-batches-label" className="block text-xs font-medium text-light-muted mb-1">
                  Batches (tick every subject the student attends)
                </span>
                <div
                  role="group"
                  aria-labelledby="new-student-batches-label"
                  className="max-h-40 overflow-y-auto space-y-1 bg-deep p-2.5 rounded-md border border-light/10"
                >
                  {batches.filter(b => !b.deleted_at).map(b => (
                    <label key={b.id} className="flex items-center gap-2 text-xs text-light cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={newStudent.batch_ids.includes(b.id)}
                        onChange={e => {
                          const nextBatchIds = e.target.checked
                            ? [...newStudent.batch_ids, b.id]
                            : newStudent.batch_ids.filter(id => id !== b.id);
                          setNewStudent({ ...newStudent, batch_ids: nextBatchIds, batch_id: nextBatchIds[0] || "" });
                        }}
                        className="rounded border-light/20 text-light focus:ring-accent"
                      />
                      <span>{b.name}</span>
                    </label>
                  ))}
                </div>
                {!batches.some(b => !b.deleted_at) && (
                  <p className="text-[11px] text-light-muted mt-1">
                    No batch yet.{" "}
                    <button
                      type="button"
                      onClick={() => { setShowNewStudentModal(false); setShowNewBatchModal(true); }}
                      className="font-semibold underline"
                    >
                      Create one first
                    </button>
                    , then come back to enroll.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="new-student-name" className="block text-xs font-medium text-light-muted mb-1">
                  Student Full Name
                </label>
                <input
                  id="new-student-name"
                  type="text"
                  required
                  placeholder="Aarav Sharma"
                  value={newStudent.full_name}
                  onChange={e => {
                    setNewStudent({ ...newStudent, full_name: e.target.value, allow_duplicate: false });
                    setStudentDuplicate(null);
                  }}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-student-roll" className="block text-xs font-medium text-light-muted mb-1">
                    Roll Number
                  </label>
                  <input
                    id="new-student-roll"
                    type="text"
                    placeholder="e.g. 101"
                    value={newStudent.roll_no}
                    onChange={e => setNewStudent({ ...newStudent, roll_no: e.target.value })}
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
                <div>
                  <PhoneInputIN
                    id="new-student-phone"
                    label="Guardian Phone (WhatsApp)"
                    required
                    value={newStudent.guardian_phone}
                    onChange={(digits) => {
                      setNewStudent({ ...newStudent, guardian_phone: digits });
                      setStudentDuplicate(null);
                    }}
                    onBlurValidate={(digits) => lookupGuardian(digits)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="new-student-guardian" className="block text-xs font-medium text-light-muted mb-1">
                  Guardian Name
                </label>
                <input
                  id="new-student-guardian"
                  type="text"
                  placeholder="Parent / Guardian"
                  value={newStudent.guardian_name}
                  onChange={e => setNewStudent({ ...newStudent, guardian_name: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="new-student-fee" className="block text-xs font-medium text-light-muted mb-1">
                  Monthly Fee (₹) <span className="font-normal">optional</span>
                </label>
                <input
                  id="new-student-fee"
                  type="number"
                  min="0"
                  placeholder="2500"
                  value={newStudent.monthly_fee}
                  onChange={e => setNewStudent({ ...newStudent, monthly_fee: e.target.value })}
                  className={`${INPUT_CLASS} tnum`}
                />
                <p className="text-[11px] text-light-muted mt-1 leading-snug">
                  Prefills this student&apos;s fee invoices later.
                </p>
              </div>

              <div>
                <label htmlFor="new-student-package" className="block text-xs font-medium text-light-muted mb-1">
                  Fee Package <span className="font-normal">optional</span>
                </label>
                <select
                  id="new-student-package"
                  value={newStudent.fee_package_id}
                  onChange={e => setNewStudent({ ...newStudent, fee_package_id: e.target.value })}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Custom amount / use the monthly fee</option>
                  {feePackages.filter(pkg => pkg.is_active).map(pkg => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} - {formatCurrency(pkg.amount_paise)} {PACKAGE_PERIOD_SHORT_LABELS[pkg.period] || pkg.period}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-light-muted mt-1 leading-snug">
                  Invoices use the package price when one is set. Leave it blank to use this student&apos;s own amount.
                </p>
              </div>

              {guardianLookup && guardianLookup.siblings > 0 && (
                <div className="p-3 bg-surface-2/60 border border-light-muted/25 rounded-md text-[11px] text-light-muted leading-snug">
                  This guardian already has {guardianLookup.siblings} student
                  {guardianLookup.siblings === 1 ? "" : "s"} enrolled
                  {guardianLookup.students?.length > 0 && (
                    <>: {guardianLookup.students.map(s => s.full_name).join(", ")}</>
                  )}
                  . Enrolling a sibling is fine.
                </div>
              )}

              {studentDuplicate && (
                <div className="p-3 bg-danger-soft border border-danger/25 rounded-md text-[11px] text-danger space-y-1">
                  <p>{studentDuplicate.error}</p>
                  <label className="flex items-start gap-2 cursor-pointer min-h-[44px] pt-1">
                    <input
                      type="checkbox"
                      checked={newStudent.allow_duplicate}
                      onChange={e => setNewStudent({ ...newStudent, allow_duplicate: e.target.checked })}
                      className="mt-0.5 rounded border-light/20 text-light focus:ring-accent"
                    />
                    <span>Enroll anyway (a different child with the same name)</span>
                  </label>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewStudentModal(false)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    creatingStudent ||
                    (Boolean(studentDuplicate) && !newStudent.allow_duplicate) ||
                    newStudent.batch_ids.length === 0
                  }
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {creatingStudent ? "Enrolling..." : "Enroll Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Teacher */}
      {showNewTeacherModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-teacher-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
        >
          <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
            <div className="flex justify-between items-center border-b border-light/10 pb-3">
              <h3 id="create-teacher-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Create Teacher Account
              </h3>
              <button
                type="button"
                onClick={() => setShowNewTeacherModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTeacher} className="space-y-3">
              <div>
                <label htmlFor="new-teacher-name" className="block text-xs font-medium text-light-muted mb-1">
                  Full Name
                </label>
                <input
                  id="new-teacher-name"
                  type="text"
                  required
                  placeholder="Prof. Rajesh Verma"
                  value={newTeacher.full_name}
                  onChange={e => setNewTeacher({ ...newTeacher, full_name: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-teacher-email" className="block text-xs font-medium text-light-muted mb-1">
                    Email
                  </label>
                  <input
                    id="new-teacher-email"
                    type="email"
                    required
                    placeholder="teacher@school.com"
                    value={newTeacher.email}
                    onChange={e => setNewTeacher({ ...newTeacher, email: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="new-teacher-password" className="block text-xs font-medium text-light-muted mb-1">
                    Password
                  </label>
                  <input
                    id="new-teacher-password"
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={newTeacher.password}
                    onChange={e => setNewTeacher({ ...newTeacher, password: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <PhoneInputIN
                id="new-teacher-phone"
                label="Phone Number (Optional, for WhatsApp invite link)"
                value={newTeacher.phone}
                onChange={(digits) => setNewTeacher({ ...newTeacher, phone: digits })}
              />

              <div>
                <span id="new-teacher-batches-label" className="block text-xs font-medium text-light-muted mb-1">
                  Assign Initial Batches
                </span>
                <div
                  role="group"
                  aria-labelledby="new-teacher-batches-label"
                  className="max-h-36 overflow-y-auto space-y-1 bg-deep p-2.5 rounded-md border border-light/10"
                >
                  {batches.filter(b => !b.deleted_at).map(b => (
                    <label key={b.id} className="flex items-center gap-2 text-xs text-light cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={newTeacher.batch_ids.includes(b.id)}
                        onChange={e => {
                          if (e.target.checked) {
                            setNewTeacher({ ...newTeacher, batch_ids: [...newTeacher.batch_ids, b.id] });
                          } else {
                            setNewTeacher({ ...newTeacher, batch_ids: newTeacher.batch_ids.filter(id => id !== b.id) });
                          }
                        }}
                        className="rounded border-light/20 text-light focus:ring-accent"
                      />
                      <span>{b.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewTeacherModal(false)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTeacher}
                  className="flex-1 min-h-[44px] bg-light hover:bg-light/90 disabled:opacity-50 text-deep rounded-md text-xs font-semibold"
                >
                  {creatingTeacher ? "Creating..." : "Create Teacher"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Assign Teacher to Batch */}
      {showAssignTeacherModal && selectedBatchForAssign && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-teacher-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 modal-fade flex items-center justify-center p-4"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-sm p-6 space-y-4 shadow-modal">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 id="assign-teacher-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Assign Teacher to {selectedBatchForAssign.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowAssignTeacherModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignTeacher} className="space-y-3">
              <div>
                <label htmlFor="assign-teacher-select" className="block text-xs font-medium text-light-muted mb-1">
                  Select Teacher
                </label>
                <select
                  id="assign-teacher-select"
                  required
                  value={selectedTeacherIdToAssign}
                  onChange={e => setSelectedTeacherIdToAssign(e.target.value)}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Choose teacher...</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignTeacherModal(false)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assigningTeacher}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {assigningTeacher ? "Assigning..." : "Confirm Assign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Issue Invoice */}
      {showNewInvoiceModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="issue-invoice-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
        >
          <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 id="issue-invoice-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Issue Fee Invoice
              </h3>
              <button
                type="button"
                onClick={() => setShowNewInvoiceModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="space-y-3">
              <div>
                <label htmlFor="new-invoice-student" className="block text-xs font-medium text-light-muted mb-1">
                  Student
                </label>
                <select
                  id="new-invoice-student"
                  required
                  value={newInvoice.student_id}
                  onChange={e => {
                    const student = studentOptions.find(s => s.id === e.target.value);
                    const studentPackage = student?.fee_package_id
                      ? feePackages.find(pkg => pkg.id === student.fee_package_id)
                      : null;
                    const fee = studentPackage
                      ? String(studentPackage.amount_paise / 100)
                      : student?.monthly_fee_paise
                        ? String(student.monthly_fee_paise / 100)
                        : "";
                    setNewInvoice({
                      ...newInvoice,
                      student_id: e.target.value,
                      package_id: studentPackage?.id || "",
                      amount_due: fee,
                    });
                  }}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Select student...</option>
                  {studentOptions.filter(s => !s.deleted_at).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.batch_names?.length ? s.batch_names.join(", ") : s.batches?.name || "General"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-invoice-package" className="block text-xs font-medium text-light-muted mb-1">
                  Fee Package <span className="font-normal">optional</span>
                </label>
                <select
                  id="new-invoice-package"
                  value={newInvoice.package_id}
                  onChange={e => {
                    const pkg = feePackages.find(item => item.id === e.target.value);
                    setNewInvoice({
                      ...newInvoice,
                      package_id: e.target.value,
                      amount_due: pkg ? String(pkg.amount_paise / 100) : newInvoice.amount_due,
                      title: pkg ? pkg.name : newInvoice.title,
                    });
                  }}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Custom amount</option>
                  {feePackages.filter(pkg => pkg.is_active).map(pkg => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} - {formatCurrency(pkg.amount_paise)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-invoice-title" className="block text-xs font-medium text-light-muted mb-1">
                  Fee Description
                </label>
                <input
                  id="new-invoice-title"
                  type="text"
                  required
                  value={newInvoice.title}
                  onChange={e => setNewInvoice({ ...newInvoice, title: e.target.value })}
                  placeholder="Term 1 Tuition Fee"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-invoice-amount" className="block text-xs font-medium text-light-muted mb-1">
                    {gstActive ? "Fee amount before GST (₹)" : "Amount due (₹)"}
                  </label>
                  <input
                    id="new-invoice-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="2500"
                    value={newInvoice.amount_due}
                    onChange={e => setNewInvoice({ ...newInvoice, package_id: "", amount_due: e.target.value })}
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
                {gstActive && Number(newInvoice.amount_due) > 0 && (
                  <div className="sm:col-span-2 p-3 bg-deep border border-light/10 rounded-md text-xs space-y-1">
                    <div className="flex justify-between gap-4 text-light-muted">
                      <span>Fee before GST</span>
                      <span className="tnum text-light">{formatCurrency(withGst(newInvoice.amount_due).subtotal)}</span>
                    </div>
                    <div className="flex justify-between gap-4 text-light-muted">
                      <span>GST @ {gstRate}%{institute?.gstin ? ` (${institute.gstin})` : ""}</span>
                      <span className="tnum text-light">{formatCurrency(withGst(newInvoice.amount_due).gst)}</span>
                    </div>
                    <div className="flex justify-between gap-4 font-semibold text-light border-t border-light/10 pt-1">
                      <span>Invoice total</span>
                      <span className="tnum">{formatCurrency(withGst(newInvoice.amount_due).total)}</span>
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="new-invoice-due-date" className="block text-xs font-medium text-light-muted mb-1">
                    Due Date
                  </label>
                  <input
                    id="new-invoice-due-date"
                    type="date"
                    required
                    value={newInvoice.due_date}
                    onChange={e => setNewInvoice({ ...newInvoice, due_date: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewInvoiceModal(false)}
                  className="flex-1 min-h-[44px] bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingInvoice}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  {creatingInvoice ? "Generating..." : "Generate Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Payment */}
      {showPaymentModal && selectedInvoiceForPayment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
        >
          <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
            <div className="flex items-center justify-between border-b border-light/10 pb-3">
              <h3 id="record-payment-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light">
                Record Fee Payment
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 bg-deep rounded-md border border-light/10 text-xs space-y-1">
              <div>
                <span className="text-light-muted">Invoice:</span>{" "}
                <span className="tnum font-semibold text-light tnum">{selectedInvoiceForPayment.invoice_no}</span>
              </div>
              <div>
                <span className="text-light-muted">Student:</span>{" "}
                <span className="font-semibold text-light">{selectedInvoiceForPayment.student?.full_name}</span>
              </div>
              <div>
                <span className="text-light-muted">Remaining Balance:</span>{" "}
                <span className="font-semibold text-light-muted tnum">
                  {formatCurrency(Number(selectedInvoiceForPayment.amount_due) - Number(selectedInvoiceForPayment.amount_paid))}
                </span>
              </div>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label htmlFor="payment-amount" className="block text-xs font-medium text-light-muted mb-1">
                  Payment Amount (₹)
                </label>
                <input
                  id="payment-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paymentForm.amount}
                  onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className={`${INPUT_CLASS} tnum`}
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-light-muted">
                  Payment Type
                </span>
                <div
                  role="group"
                  aria-label="Payment type"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                >
                  {PAYMENT_MODE_OPTIONS.map((mode) => {
                    const selected = paymentForm.payment_mode === mode.value;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setPaymentForm({ ...paymentForm, payment_mode: mode.value })}
                        className={`min-h-[44px] rounded-md border px-3 text-xs font-semibold ${
                          selected
                            ? "border-accent/50 bg-accent-soft text-light"
                            : "border-light/15 bg-deep text-light-muted hover:border-light/30 hover:text-light"
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="payment-reference" className="block text-xs font-medium text-light-muted mb-1">
                  Reference / Transaction # (Optional)
                </label>
                <input
                  id="payment-reference"
                  type="text"
                  placeholder="UPI Txn ID, Cheque #, or Receipt Ref"
                  value={paymentForm.reference_no}
                  onChange={e => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="rounded-md border border-light/10 bg-deep p-3.5">
                <ToggleSquash
                  checked={Boolean(paymentForm.send_whatsapp)}
                  disabled={!selectedInvoiceForPayment?.student?.guardian_phone || isQuotaReached}
                  onChange={() =>
                    setPaymentForm((prev) => ({ ...prev, send_whatsapp: !prev.send_whatsapp }))
                  }
                  label="Send WhatsApp receipt to parent"
                />
                <p className="tnum mt-1 text-[11px] text-light-muted">
                  {!selectedInvoiceForPayment?.student?.guardian_phone
                    ? "No guardian phone number saved for this student."
                    : isQuotaReached
                    ? "Yearly credit allowance reached. Receipt will still be saved for printing."
                    : `Sends amount, ${formatPaymentModeLabel(paymentForm.payment_mode)}, and receipt number to ${selectedInvoiceForPayment.student.guardian_phone}.`}
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPayment}
                  className="btn-primary flex-1"
                >
                  {recordingPayment
                    ? paymentForm.send_whatsapp
                      ? "Saving & sending..."
                      : "Saving..."
                    : paymentForm.send_whatsapp
                    ? "Save & Send Receipt"
                    : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bulk Issue Invoices by Batch */}
      {showBulkInvoiceModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-invoice-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-deep/80 p-4 modal-fade sm:items-center"
        >
          <div className="my-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-[10px] border border-light/15 bg-surface-1 p-6 shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="bulk-invoice-modal-title" className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-light flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-light" />
                  <span>Bulk Issue Invoices to Batch</span>
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-light-muted">
                  Generates an individual fee invoice for every active student in the selected cohort
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkInvoiceModal(false)}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-light-muted hover:text-light hover:bg-surface-2 rounded-md shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBulkInvoice} className="space-y-4">
              <div>
                <label htmlFor="bulk-invoice-batch" className="block text-xs font-medium text-light-muted mb-1">
                  Target Academic Batch
                </label>
                <select
                  id="bulk-invoice-batch"
                  required
                  value={bulkInvoice.batch_id}
                  onChange={e => {
                    setBulkInvoice({ ...bulkInvoice, batch_id: e.target.value });
                    setBulkPreview(null);
                  }}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Choose a batch...</option>
                  <option value="__ALL__">
                    All Active Batches (Entire Institute)
                  </option>
                  {batches.filter(b => !b.deleted_at).map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.student_count || 0} enrolled)
                    </option>
                  ))}
                </select>
                {bulkInvoice.batch_id && (
                  <div className="mt-1.5 text-xs text-light font-medium flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      Will check{" "}
                      <strong className="tnum">
                        {bulkInvoice.batch_id === "__ALL__"
                          ? studentOptions.filter(s => !s.deleted_at && s.is_active !== false).length
                          : studentOptions.filter(s => !s.deleted_at && (s.batch_ids || [s.batch_id]).includes(bulkInvoice.batch_id)).length}
                      </strong>{" "}
                      active students
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="bulk-invoice-package" className="block text-xs font-medium text-light-muted mb-1">
                  Fee Package <span className="font-normal">optional</span>
                </label>
                <select
                  id="bulk-invoice-package"
                  value={bulkInvoice.package_id}
                  onChange={e => {
                    const pkg = feePackages.find(item => item.id === e.target.value);
                    setBulkInvoice({
                      ...bulkInvoice,
                      package_id: e.target.value,
                      amount_due: pkg ? String(pkg.amount_paise / 100) : bulkInvoice.amount_due,
                      title: pkg ? pkg.name : bulkInvoice.title,
                    });
                  }}
                  className={`w-full ${SELECT_CLASS}`}
                >
                  <option value="">Each student&apos;s own package or saved fee</option>
                  {feePackages.filter(pkg => pkg.is_active).map(pkg => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} - {formatCurrency(pkg.amount_paise)}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-light-muted mt-1 leading-snug">
                  Pick one package for the whole batch, or leave it to each student&apos;s own package or saved amount.
                </p>
              </div>

              <div>
                <label htmlFor="bulk-invoice-title" className="block text-xs font-medium text-light-muted mb-1">
                  Fee Description / Title
                </label>
                <input
                  id="bulk-invoice-title"
                  type="text"
                  required
                  value={bulkInvoice.title}
                  onChange={e => setBulkInvoice({ ...bulkInvoice, title: e.target.value })}
                  placeholder="e.g. October 2026 Tuition Fee"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bulk-invoice-amount" className="block text-xs font-medium text-light-muted mb-1">
                    Amount Per Student (₹) <span className="font-normal">optional</span>
                  </label>
                  <input
                    id="bulk-invoice-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="2500"
                    value={bulkInvoice.amount_due}
                    onChange={e => setBulkInvoice({ ...bulkInvoice, amount_due: e.target.value })}
                    className={`${INPUT_CLASS} tnum`}
                  />
                </div>
                <div>
                  <label htmlFor="bulk-invoice-due-date" className="block text-xs font-medium text-light-muted mb-1">
                    Due Date
                  </label>
                  <input
                    id="bulk-invoice-due-date"
                    type="date"
                    required
                    value={bulkInvoice.due_date}
                    onChange={e => setBulkInvoice({ ...bulkInvoice, due_date: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {bulkPreview && (
                <div
                  className={`rounded-lg border p-3 text-xs space-y-1 ${
                    bulkPreview.missingCount > 0
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                      : "bg-accent/10 border-accent/30 text-light"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>
                      Preview: {bulkPreview.eligibleCount} / {bulkPreview.totalStudents} eligible
                    </span>
                    <span className="tnum">{formatCurrency(bulkPreview.totalAmountPaise)}</span>
                  </div>
                  {bulkPreview.missingCount > 0 && (
                    <p className="text-[11px] leading-snug">
                      Missing fee amount or package for {bulkPreview.missingCount} student(s):{" "}
                      {(bulkPreview.missingNames || []).slice(0, 5).join(", ")}
                      {bulkPreview.missingCount > 5 ? ` and ${bulkPreview.missingCount - 5} more` : ""}
                      . Enter an amount or package above before issuing.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-light/10">
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkInvoiceModal(false);
                    setBulkPreview(null);
                  }}
                  className="min-h-[44px] px-4 bg-deep hover:bg-surface-2 text-light border border-light/20 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePreviewBulkInvoice}
                  disabled={previewingBulk || !bulkInvoice.batch_id}
                  className="min-h-[44px] px-4 bg-surface-2 hover:bg-deep text-light border border-light/20 disabled:opacity-50 rounded-lg text-xs font-semibold"
                >
                  {previewingBulk ? "Checking..." : "Preview Count & Total"}
                </button>
                <button
                  type="submit"
                  disabled={creatingBulkInvoice}
                  className="flex-1 min-h-[44px] px-4 bg-light hover:bg-light/90 disabled:opacity-50 text-deep rounded-md text-xs font-semibold"
                >
                  {creatingBulkInvoice
                    ? "Generating..."
                    : bulkInvoice.batch_id === "__ALL__"
                    ? "Issue to All Batches"
                    : "Generate Batch Invoices"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Bulk Import Modal */}
      <ExcelStudentImportModal
        isOpen={showExcelImportModal}
        onClose={() => setShowExcelImportModal(false)}
        batches={batches.filter(b => !b.deleted_at)}
        onImportSuccess={() => {
          setStudentOptions([]);
          fetchStudents();
          fetchStudentStats();
          loadRecentImports();
          fetchBatches(showArchivedBatches);
        }}
      />

      {/* Transfer Student Safeguard Modal */}
      <TransferStudentModal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        student={selectedStudentForTransfer}
        batches={batches.filter(b => !b.deleted_at)}
        onTransferSuccess={() => {
          setStudentOptions([]);
          fetchStudents();
          fetchStudentStats();
          fetchBatches(showArchivedBatches);
        }}
      />

      {/* Printable Invoice & Receipt Modal */}
      <InvoiceReceiptModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        data={modalDocData}
        institute={institute}
        type={modalDocType}
        onSendWhatsApp={
          modalDocType === "receipt" && modalDocData?.student?.guardian_phone
            ? () => handleSendReceiptWhatsApp(modalDocData)
            : null
        }
        sendingWhatsApp={sendingReceiptId === modalDocData?.id}
      />

      {/* Student Profile & History Modal */}
      <StudentProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        student={selectedStudentForProfile}
      />

      {/* Per student batch membership editor */}
      <StudentBatchesModal
        student={studentBatchesFor}
        batches={batches}
        selected={studentBatchSelection}
        saving={savingStudentBatches}
        error={studentBatchesError}
        onToggle={toggleStudentBatch}
        onSave={handleSaveStudentBatches}
        onClose={() => setStudentBatchesFor(null)}
      />

      {/* Custom Message Template Phrasing Editor */}
      <TemplateEditorModal
        isOpen={showTemplateEditorModal}
        onClose={() => setShowTemplateEditorModal(false)}
      />

      {/* Managed Allowance Increase Request Modal (Pricing & Provider Hidden) */}
      <PlanUpgradeModal
        isOpen={showPlanUpgradeModal}
        onClose={() => setShowPlanUpgradeModal(false)}
        effectiveLimit={effectiveLimit}
        quotaRemaining={Math.max(0, effectiveLimit - messagesUsedThisMonth)}
      />

      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ""}
        description={confirmDialog?.description || ""}
        confirmLabel={confirmDialog?.confirmLabel || "Confirm"}
        danger={Boolean(confirmDialog?.danger)}
        holdToConfirm={Boolean(confirmDialog?.holdToConfirm)}
        inputLabel={confirmDialog?.inputLabel || ""}
        inputPlaceholder={confirmDialog?.inputPlaceholder || ""}
        inputValue={confirmInput}
        onInputChange={setConfirmInput}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog?.onConfirm || confirmBusy) return;
          const action = confirmDialog.onConfirm;
          const val = confirmInput;
          setConfirmBusy(true);
          try {
            await action(val);
            setConfirmDialog(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </>
  );
}
