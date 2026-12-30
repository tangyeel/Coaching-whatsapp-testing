"use client";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import PhoneInputIN, { isValidIndianMobile } from "@/components/ui/PhoneInputIN";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import PortalShell from "@/components/portal/PortalShell";
import SearchExpand from "@/components/ui/SearchExpand";
import ReportSchedule from "@/components/dashboard/ReportSchedule";
import ScheduleEditor from "@/components/fees/ScheduleEditor";
import StaffDirectory from "@/components/dashboard/StaffDirectory";
import StaffWorkspace from "@/components/dashboard/StaffWorkspace";
import PaymentModal from "@/components/dashboard/PaymentModal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/Toast";
import useDialogKeys from "@/components/ui/useDialogKeys";
import AdmissionsTab from "@/components/dashboard/AdmissionsTab";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import { formatCurrency, formatDate } from "@/lib/utils";
import { resolveEffectiveLimit, getEffectiveUsedForCurrentMonth } from "@/lib/quota.mjs";
import { sendMessagesInChunks } from "@/lib/chunkedSend.mjs";
import { PACKAGE_PERIOD_SHORT_LABELS, gstPreviewFromRupees } from "@/lib/feePackages.mjs";
import { formatPaymentModeLabel } from "@/lib/feeReceipt.mjs";
import { INPUT_CLASS, SELECT_CLASS } from "@/lib/uiClasses.mjs";
import { computeTrialState } from "@/lib/trial.mjs";
import { currentAcademicYear } from "@/lib/academicYear.mjs";
import { Users, Layers, Receipt, Settings, School, UserCheck, MessageSquare, X, Archive, FileSpreadsheet, TrendingUp, Copy, Check, QrCode } from "lucide-react";
import {BranchSummary} from "@/components/admin/BranchGroups";
import DashboardOverview from "@/components/dashboard/DashboardOverview";
import BatchDirectory from "@/components/dashboard/BatchDirectory";
import StudentDirectory from "@/components/dashboard/StudentDirectory";
import FacultyDirectory from "@/components/dashboard/FacultyDirectory";
import FeeLedger from "@/components/dashboard/FeeLedger";
const OnboardingChecklist = dynamic(() => import("@/components/OnboardingChecklist"), { ssr: false });
const FirstRunSetup = dynamic(() => import("@/components/FirstRunSetup"), { ssr: false });
const FeePackagesPanel = dynamic(() => import("@/components/fees/FeePackagesPanel"), { ssr: false });
const BatchMembersModal = dynamic(() => import("@/components/batches/BatchMembersModal"), { ssr: false });
const RolloverPlanModal = dynamic(() => import("@/components/batches/RolloverPlanModal"), { ssr: false });
const DashboardMessagesTab = dynamic(() => import("@/components/dashboard/DashboardMessagesTab"), { ssr: false });
const DashboardSettingsTab = dynamic(() => import("@/components/dashboard/DashboardSettingsTab"), { ssr: false });
const InvoiceReceiptModal = dynamic(() => import("@/components/InvoiceReceiptModal"), { ssr: false });
const TransferStudentModal = dynamic(() => import("@/components/TransferStudentModal"), { ssr: false });
const ExcelStudentImportModal = dynamic(() => import("@/components/ExcelStudentImportModal"), { ssr: false });
const StudentProfileModal = dynamic(() => import("@/components/StudentProfileModal"), { ssr: false });
const StudentBatchesModal = dynamic(() => import("@/components/students/StudentBatchesModal"), { ssr: false });
const TemplateEditorModal = dynamic(() => import("@/components/TemplateEditorModal"), { ssr: false });
const PlanUpgradeModal = dynamic(() => import("@/components/PlanUpgradeModal"), { ssr: false });
const ReceptionPostersModal = dynamic(() => import("@/components/ReceptionPostersModal"), { ssr: false });
const AttendanceAnalyticsView = dynamic(() => import("@/components/charts/AttendanceAnalyticsView"), { ssr: false });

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
  const [showPostersModal, setShowPostersModal] = useState(false);
  const [postersInitialTab, setPostersInitialTab] = useState("qr");
  const [studentQuickFilter, setStudentQuickFilter] = useState("all"); // "all" | "unassigned" | "multi_batch" | "wa_paused" | "no_phone"
  const [selectedStudentForProfile, setSelectedStudentForProfile] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [remindingAllOverdue, setRemindingAllOverdue] = useState(false);
  const [remindOverdueProgress, setRemindOverdueProgress] = useState("");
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
      if (data.role === "student") { router.replace("/student"); return; }
      if (data.role === "teacher") { router.replace("/teacher"); return; }
      if (data.role === "global_admin") { router.replace("/admin"); return; }

      setProfile(data.profile);
      setInstitute(data.institute);
      if (["accountant","receptionist"].includes(data.role)) { setLoading(false); return; }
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
    showPostersModal ||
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
      if (filterBatchId && studentQuickFilter !== "unassigned") {
        params.set("batch_id", filterBatchId);
      }
      if (studentQuickFilter === "unassigned") {
        params.set("unassigned", "1");
      }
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

  useEffect(()=>{
    if (activeTab!=="messages" || !messageJobs.some(job=>["processing","pending"].includes(job.status))) return;
    const timer=setInterval(()=>{if(!document.hidden) fetchMessageJobs();},10000);
    return ()=>clearInterval(timer);
  },[activeTab,messageJobs]);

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

  function handleCancelJob(job) {
    setConfirmDialog({
      title:"Cancel queued messages?",
      description:"Stops waiting recipients. Messages already being sent cannot be recalled.",
      confirmLabel:"Stop queued messages",danger:true,holdToConfirm:false,
      onConfirm:async()=>{
        try {
          const response=await fetch("/api/messages/cancel",{
            method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({job_id:job.id}),
          });
          const result=await response.json();
          if (!response.ok) throw new Error(result.error || "Could not stop messages");
          toast.success(result.stopped+" queued messages cancelled.");
        } catch(error) { toast.error(error.message); }
        finally { fetchMessageJobs(); }
      },
    });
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
        const skipped = Number(json.skippedDuplicateCount) || 0;
        const created = Number(json.createdCount) || 0;
        if (created === 0 && skipped > 0) {
          toast.info(
            `All ${skipped} student${skipped === 1 ? "" : "s"} already have this invoice (0 duplicates created).`
          );
        } else if (skipped > 0) {
          toast.success(
            `Generated ${created} fee invoice${created === 1 ? "" : "s"} (${skipped} already billed, skipped).`
          );
        } else {
          toast.success(
            `Generated ${created} fee invoice${created === 1 ? "" : "s"}${isAll ? " across all active batches" : " for cohort"}!`
          );
        }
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
    const pendingKey = "payment:" + profile.id + ":" + selectedInvoiceForPayment.id;
    const wantsWhatsApp = Boolean(paymentForm.send_whatsapp);
    try {
      const attempt = JSON.parse(sessionStorage.getItem(pendingKey) || "null") || {
        idempotency_key: crypto.randomUUID(),
        payment_date: new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"}).format(new Date()),
      };
      sessionStorage.setItem(pendingKey, JSON.stringify(attempt));
      const res = await fetch("/api/fees/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_id: selectedInvoiceForPayment.id,
          ...paymentForm,
          ...attempt,
          send_whatsapp: wantsWhatsApp,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        sessionStorage.removeItem(pendingKey);
        setShowPaymentModal(false);
        setPaymentForm({
          amount: "",
          payment_mode: "cash",
          reference_no: "",
          notes: "",
          send_whatsapp: true,
        });
        setPaymentsPage(1);
        if(profile.role==="institute_admin"){
          fetchInvoices();
          fetchRecentPayments(1);
        }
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
        if (json.duplicate) toast.success("Existing receipt recovered.");
        else if (json.whatsapp?.queued) toast.success("Payment recorded. Receipt queued.");
        else if (wantsWhatsApp && json.whatsapp?.ok) {
          toast.success("Payment recorded & WhatsApp receipt sent!");
        } else if (wantsWhatsApp && !json.whatsapp?.ok) {
          toast.error(
            `Payment recorded, but WhatsApp receipt failed: ${json.whatsapp?.error || "check provider"}`
          );
        } else {
          toast.success("Payment recorded & receipt generated!");
        }
      } else {
        if ([400,404,409].includes(res.status)) sessionStorage.removeItem(pendingKey);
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
              ref:payment.id, student_id: payment.student_id,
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
      if (json.queuedCount) { toast.success("Receipt queued."); fetchMessageJobs(); return; }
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
              ref:inv.id, student_id: inv.student_id,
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
      if (json.queuedCount) { toast.success("Reminder queued."); fetchMessageJobs(); return; }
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

  async function executeRemindAllOverdue(targetInvoices) {
    const remaining = Math.max(0, effectiveLimit - messagesUsedThisMonth);
    const eligible = targetInvoices
      .filter((inv) => inv.student?.guardian_phone)
      .slice(0, remaining);

    if (eligible.length === 0) {
      toast.info(
        remaining === 0
          ? "WhatsApp quota reached. Top up or upgrade before sending reminders."
          : "No overdue invoices have a guardian phone number."
      );
      return;
    }

    const recipients = eligible.map(inv=>({ref:inv.id,student_id:inv.student_id}));

    setRemindingAllOverdue(true);
    setRemindOverdueProgress(`0/${recipients.length}`);
    try {
      const response=await fetch("/api/messages/send",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({template_key:"fee_reminder",queue_overdue:true,recipients}),
      });
      const queued=await response.json();
      // Only explicit pre-dispatch refusal permits the legacy synchronous path.
      const result = response.status===409 && queued.code==="QUEUE_DISABLED" ? await sendMessagesInChunks({
        templateKey: "fee_reminder",
        recipients,
        onProgress: ({ processed, total }) => {
          setRemindOverdueProgress(`${processed}/${total}`);
        },
      }) : queued;
      if (result.usedThisMonth !== undefined && institute) {
        setInstitute({ ...institute, messages_sent_this_month: result.usedThisMonth });
      }
      fetchMessageJobs();
      if (result.success) {
        toast.success(
          result.queuedCount ? result.queuedCount+" reminders queued." : `Overdue reminders finished: ${result.successCount} sent, ${result.failedCount} failed.`
        );
      } else {
        toast.error(
          `${result.partial ? `Sent ${result.successCount} before stopping: ` : ""}${result.error || "Failed to send overdue reminders"}`
        );
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setRemindingAllOverdue(false);
      setRemindOverdueProgress("");
    }
  }

  function handleRemindAllOverdue() {
    if (isQuotaReached) {
      toast.info("WhatsApp quota reached. Upgrade or renew to send reminders.");
      return;
    }
    const batchOverdue = feeFilterBatchId
      ? overdueInvoices.filter((inv) => {
          const opt = studentOptions.find((o) => String(o.id) === String(inv.student_id));
          if (opt && Array.isArray(opt.batch_ids) && opt.batch_ids.length > 0) {
            return opt.batch_ids.map(String).includes(String(feeFilterBatchId));
          }
          if (inv.student?.batch_id) return String(inv.student.batch_id) === String(feeFilterBatchId);
          const bName = batches.find((b) => String(b.id) === String(feeFilterBatchId))?.name;
          return Boolean(bName && inv.student?.batches?.name === bName);
        })
      : overdueInvoices;
    const withPhone = batchOverdue.filter((inv) => inv.student?.guardian_phone);
    if (withPhone.length === 0) {
      toast.info("No overdue invoices with a guardian phone number found.");
      return;
    }
    const remaining = Math.max(0, effectiveLimit - messagesUsedThisMonth);
    const sendCount = Math.min(withPhone.length, remaining);
    const cappedNote =
      withPhone.length > remaining
        ? ` Capped to ${sendCount} due to your remaining quota (${remaining} left).`
        : "";
    setConfirmDialog({
      title: `Remind ${sendCount} overdue parent${sendCount === 1 ? "" : "s"}?`,
      description: `Sends WhatsApp fee reminders in safe batches for ${sendCount} overdue invoice${sendCount === 1 ? "" : "s"}.${cappedNote}`,
      confirmLabel: `Remind ${sendCount}`,
      danger: false,
      holdToConfirm: false,
      onConfirm: () => executeRemindAllOverdue(withPhone),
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
  }, [searchStudent, filterBatchId, showArchivedStudents, studentSortField, studentSortDir, studentQuickFilter]);

  // Search, filter, sort and paging run on the server; the roster never has to
  // be loaded whole just to show 25 rows.
  useEffect(() => {
    if (loading || profile?.role!=="institute_admin") return;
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
    studentQuickFilter,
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
    { id: "admissions", label: "Admissions", icon: Users },
    { id: "students", label: "Students", icon: Users, count: totalStudents },
    { id:"schedules",label:"Fee schedules",icon:Receipt },
    { id:"staff",label:"Staff access",icon:UserCheck },
    { id: "teachers", label: "Teachers", icon: UserCheck, count: totalTeachers },
    { id: "fees", label: "Fees", icon: Receipt, count: overdueInvoices.length > 0 ? overdueInvoices.length : null, warn: overdueInvoices.length > 0 },
    { id: "analytics", label: "Attendance", icon: TrendingUp },
    { id: "messages", label: "Messages", icon: MessageSquare },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  if (loading) {
    return <PortalSkeleton label="Loading institute ledger" />;
  }

  if (["accountant","receptionist"].includes(profile?.role)) return <>
    <StaffWorkspace profile={profile} institute={institute} onCollect={openCollectModal} revision={modalDocData?.id}/>
    {showPaymentModal && selectedInvoiceForPayment &&
      <PaymentModal hideMessaging {...{selectedInvoiceForPayment,setShowPaymentModal,paymentForm,setPaymentForm,
        recordingPayment,handleRecordPayment,isQuotaReached}}/>}
    <InvoiceReceiptModal isOpen={receiptModalOpen} onClose={()=>setReceiptModalOpen(false)}
      data={modalDocData} institute={institute} type="receipt"/>
  </>;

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
            <>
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
              <button
                type="button"
                onClick={() => {
                  setPostersInitialTab("qr");
                  setShowPostersModal(true);
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md border border-light/10 px-3 text-[11px] font-medium text-light hover:bg-surface-2"
              >
                <span className="truncate">Reception QR &amp; Guide</span>
                <QrCode className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              </button>
            </>
          )}
        </>
      }
    >
          {activeTab === "overview" && (
            <DashboardOverview {...{
              todayStr, institute, overdueInvoices, setFeeFilterBatchId,
              setFeeFilterStatus, setActiveTab, openNewStudentModal, trialState,
              isQuotaReached, usagePercentage, effectiveLimit, messagesUsedThisMonth,
              setShowPlanUpgradeModal, activeBatchList, rosterTotal, fetchBatches,
              showArchivedBatches, setShowExcelImportModal, setPostersInitialTab, setShowPostersModal,
              students, batches, invoices, setInstitute,
              totalStudents, totalBatches, totalRevenueCollectedPaise, totalTeachers,
              totalRevenueDuePaise, totalOverdueBalancePaise, dueSoonInvoices, totalDueSoonBalancePaise,
              unassignedCount, openNewInvoiceModal, setShowNewBatchModal, setShowNewTeacherModal,
              FirstRunSetup, OnboardingChecklist,
            }} />
          )}

          {/* ============================================================ */}
          {/* TAB 2: BATCHES MANAGEMENT                                    */}
          {/* ============================================================ */}
          {activeTab === "batches" && (
            <BatchDirectory {...{
              institute, handleCopyAdmitLink, copiedAdmitLink, setPostersInitialTab,
              setShowPostersModal, showArchivedBatches, setShowArchivedBatches, fetchBatches,
              activeBatchList, setRolloverYear, setRolloverError, setShowRolloverModal,
              setShowNewBatchModal, trialState, isQuotaReached, usagePercentage,
              effectiveLimit, messagesUsedThisMonth, setShowPlanUpgradeModal, batches,
              openBatchMembers, setSelectedBatchForAssign, setSelectedTeacherIdToAssign, setShowAssignTeacherModal,
              setArchiveModalBatch, handleRestoreBatch,
            }} />
          )}

          {/* ============================================================ */}
          {/* TAB 3: STUDENTS DIRECTORY & EXCEL IMPORT                     */}
          {/* ============================================================ */}
          {activeTab==="schedules" && <ScheduleEditor/>}
          {activeTab==="staff" && <StaffDirectory profile={profile}/>}
          {activeTab === "admissions" && <AdmissionsTab batches={batches} students={students} onEnrolled={fetchStudents} />}
          {activeTab === "students" && (
            <StudentDirectory {...{
              setShowExcelImportModal, showArchivedStudents, filterBatchId, openNewStudentModal,
              studentSearchInputRef, searchStudentInput, setSearchStudentInput, shortcutHint,
              setFilterBatchId, batches, setShowArchivedStudents, students,
              rosterTotal, unassignedTotal, studentQuickFilter, setStudentQuickFilter,
              trialState, isQuotaReached, usagePercentage, effectiveLimit,
              messagesUsedThisMonth, setShowPlanUpgradeModal, recentImports, handleRevertImport,
              revertingImportId, setSelectedStudentForProfile, setProfileModalOpen, openStudentBatches,
              setSelectedStudentForTransfer, setTransferModalOpen, setArchiveModalStudent, handleRestoreStudent,
              toggleStudentSort, studentSortField, studentSortDir, studentFilterTotal,
              studentPage, STUDENTS_PER_PAGE, setStudentPage, totalStudentPages,
            }} />
          )}

          {/* ============================================================ */}
          {/* TAB 4: TEACHERS & STAFF MANAGEMENT                           */}
          {/* ============================================================ */}
          {activeTab === "teachers" && (
            <FacultyDirectory {...{
              setShowNewTeacherModal, teachers, handleToggleTeacherActive, togglingTeacherId,
              generatingTeacherLinkId, handleCopyTeacherInviteLink,
            }} />
          )}

          {/* ============================================================ */}
          {/* TAB 5: FEES & INVOICES LEDGER                                */}
          {/* ============================================================ */}
          {activeTab === "fees" && (
            <FeeLedger {...{
              openBulkInvoiceModal, triggerDownload, feeFilterBatchId, openNewInvoiceModal,
              trialState, isQuotaReached, usagePercentage, effectiveLimit,
              messagesUsedThisMonth, setShowPlanUpgradeModal, feePackages, packageForm,
              setPackageForm, handleCreatePackage, handleTogglePackage, savingPackage,
              packageError, gstActive, gstRate, overdueInvoices,
              studentOptions, batches, feeFilterStatus, setFeeFilterStatus,
              setInvoicePage, handleRemindAllOverdue, remindingAllOverdue, remindOverdueProgress,
              setFeeFilterBatchId, filteredInvoices, invoices, filteredFeeDuePaise,
              filteredFeePaidPaise, safeInvoicePage, INVOICES_PER_PAGE, paginatedInvoices,
              feeDeliveryStatus, handleSendFeeReminder, sendingReminderId, openCollectModal,
              openEditInvoice, handleCancelInvoice, cancellingInvoiceId, setModalDocData,
              setModalDocType, setReceiptModalOpen, fetchRecentPayments, paymentsPage,
              loadingPayments, PAYMENTS_PER_PAGE, paymentsTotal, setPaymentsPage,
              recentPayments, handleSendReceiptWhatsApp, sendingReceiptId, handleReversePayment,
              reversingPaymentId, FeePackagesPanel,
            }} />
          )}

          {/* ============================================================ */}
          {/* TAB: ATTENDANCE TRENDS & RETENTION INTELLIGENCE              */}
          {/* ============================================================ */}
          {activeTab === "analytics" && (
            <><BranchSummary/><ReportSchedule initial={institute?.monthly_reports_from}/><AttendanceAnalyticsView batches={batches.filter(b => !b.deleted_at)} /></>
          )}

          {/* ============================================================ */}
          {/* TAB 6: WHATSAPP DISPATCH OUTBOX & USAGE METER                */}
          {/* ============================================================ */}
          {activeTab === "messages" && (
            <DashboardMessagesTab
              institute={institute}
              messagesUsedThisMonth={messagesUsedThisMonth}
              effectiveLimit={effectiveLimit}
              usagePercentage={usagePercentage}
              usageBarColor={usageBarColor}
              isQuotaReached={isQuotaReached}
              supportEmail={supportEmail}
              messageJobs={messageJobs}
              paginatedJobs={paginatedJobs}
              safeJobPage={safeJobPage}
              jobsPerPage={JOBS_PER_PAGE}
              retryingJobId={retryingJobId}
              onChangeJobPage={setJobPage}
              onRetryJob={handleRetryJob}
              onCancelJob={handleCancelJob}
              onOpenUpgrade={() => setShowPlanUpgradeModal(true)}
            />
          )}

          {/* ============================================================ */}
          {/* TAB 7: INSTITUTE SETTINGS & 2-SLOT BRANDING                  */}
          {/* ============================================================ */}
          {activeTab === "settings" && (
            <DashboardSettingsTab
              institute={institute}
              settingsForm={settingsForm}
              setSettingsForm={setSettingsForm}
              isSavingSettings={isSavingSettings}
              onSaveSettings={handleSaveSettings}
              passwordForm={passwordForm}
              setPasswordForm={setPasswordForm}
              changingPassword={changingPassword}
              onChangePassword={handleChangePassword}
              restoringChecklist={restoringChecklist}
              onRestoreChecklist={handleRestoreChecklist}
              feeAutopilot={feeAutopilot}
              isUpdatingAutopilot={isUpdatingAutopilot}
              onToggleAutopilot={handleToggleAutopilot}
              bannerColor={bannerColor}
              setBannerColor={setBannerColor}
              logoPreview={logoPreview}
              onLogoSelect={handleLogoSelect}
              brandingSuccess={brandingSuccess}
              isSavingBranding={isSavingBranding}
              onSaveBranding={handleSaveBranding}
              onOpenTemplateEditor={() => setShowTemplateEditorModal(true)}
              reverifyingWhatsApp={reverifyingWhatsApp}
              onReverifyWhatsApp={handleReverifyWhatsApp}
              testPhone={testPhone}
              setTestPhone={setTestPhone}
              testingConnection={testingConnection}
              onTestWhatsApp={handleTestWhatsApp}
              testResult={testResult}
              waTemplates={waTemplates}
              waTemplatesFetched={waTemplatesFetched}
              loadingWaTemplates={loadingWaTemplates}
              onFetchWaTemplates={fetchWaTemplates}
              auditLogs={auditLogs}
              loadingAudit={loadingAudit}
              onFetchAuditLogs={fetchAuditLogs}
            />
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

      {showPaymentModal && selectedInvoiceForPayment && (
        <PaymentModal {...{selectedInvoiceForPayment,setShowPaymentModal,paymentForm,setPaymentForm,
          recordingPayment,handleRecordPayment,isQuotaReached}} />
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
                      Preview: {bulkPreview.eligibleCount} new / {bulkPreview.totalStudents} checked
                    </span>
                    <span className="tnum">{formatCurrency(bulkPreview.totalAmountPaise)}</span>
                  </div>
                  {bulkPreview.skippedDuplicateCount > 0 && (
                    <p className="text-[11px] leading-snug text-light-muted">
                      {bulkPreview.skippedDuplicateCount} already billed with this title &amp; due date (skipped):{" "}
                      {(bulkPreview.skippedDuplicateNames || []).slice(0, 5).join(", ")}
                      {bulkPreview.skippedDuplicateCount > 5
                        ? ` and ${bulkPreview.skippedDuplicateCount - 5} more`
                        : ""}
                      .
                    </p>
                  )}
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

      {/* Printable Reception Admission QR & Parent WhatsApp Guide Posters */}
      <ReceptionPostersModal
        isOpen={showPostersModal}
        onClose={() => setShowPostersModal(false)}
        institute={institute}
        initialTab={postersInitialTab}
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
