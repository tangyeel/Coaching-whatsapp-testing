"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate, getContrastInk, normalizePhone } from "@/lib/utils";
import { toast } from "@/components/Toast";
import { getPlanDetails } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import { formatCurrency } from "@/lib/money.mjs";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import {
  advanceBillingYear,
  resolveEffectiveLimit,
  getEffectiveUsedForCurrentMonth,
} from "@/lib/quota.mjs";
import {
  Plus,
  School,
  AlertCircle,
  CheckCircle2,
  Search,
  KeyRound,
  Activity,
  Sliders,
  X,
  Copy,
  Check,
  AlertTriangle,
  IndianRupee,
  RefreshCw,
  FileText,
  Inbox,
  BarChart3,
  ArrowUpRight,
  Phone,
  Mail,
  CreditCard,
  MessageCircle,
  RotateCcw,
  Bell,
  Link2,
  MoreHorizontal,
} from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import PortalShell from "@/components/portal/PortalShell";
import LedgerStrip from "@/components/portal/LedgerStrip";
import PageHeader from "@/components/ui/PageHeader";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import OnboardInstituteModal from "@/components/admin/OnboardInstituteModal";
import MessagingMetricsTab from "@/components/admin/MessagingMetricsTab";
import OriginMenu from "@/components/ui/OriginMenu";

const TABS = [
  { id: "tenants", label: "Tenants", icon: School },
  { id: "messaging", label: "Messaging & Cost", icon: Activity },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "operator", label: "Operator Bot", icon: MessageCircle },
  { id: "demos", label: "Enquiries", icon: Inbox },
  { id: "audit", label: "Audit Log", icon: FileText },
];

const TENANT_FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "renewing_soon", label: "Renewing 30d" },
  { id: "near_quota", label: "Near Limit (80%+)" },
  { id: "suspended", label: "Suspended" },
  { id: "dormant", label: "Dormant" },
  { id: "no_creds", label: "Needs Sender" },
];

const DEMO_STATUS_META = {
  new: {
    label: "New",
    badge: "bg-surface-2 text-light-muted border-light-muted/20",
    accent: "border-l-light-muted",
  },
  contacted: {
    label: "Contacted",
    badge: "bg-surface-2 text-light border-light/20",
    accent: "border-l-light-muted",
  },
  converted: {
    label: "Converted",
    badge: "bg-accent-soft text-light border-accent/20",
    accent: "border-l-accent",
  },
  archived: {
    label: "Archived",
    badge: "bg-surface-2 text-light-subtle border-light/10",
    accent: "border-l-light/20",
  },
};

function todayIso() {
  return new Date().toISOString().split("T")[0];
}

function emptyOnboardForm() {
  const today = todayIso();
  return {
    name: "",
    admin_name: "",
    email: "",
    password: "",
    contact_person: "",
    contact_email: "",
    contact_whatsapp: "",
    contact_phone: "",
    address: "",
    operator_notes: "",
    whatsapp_sender_mode: "shared",
    whatsapp_provider: "gupshup",
    gupshup_api_key: "",
    gupshup_app_name: "",
    gupshup_app_id: "",
    gupshup_source_number: "",
    whatsapp_token: "",
    phone_number_id: "",
    invoice_prefix: "INV",
    receipt_prefix: "REC",
    plan_tier: "starter",
    msg_limit_override: "",
    current_period_start: today,
    current_period_end: advanceBillingYear(today),
    auto_renew: true,
  };
}

const EMPTY_DEMO_FORM = {
  institute_name: "",
  contact_name: "",
  contact_phone: "",
  contact_email: "",
  student_count_estimate: "50-200",
  notes: "",
};

function hasWhatsAppCredentials(inst) {
  const hasGupshup = Boolean(
    inst.gupshup_api_key && inst.gupshup_app_name && (inst.gupshup_source_number || inst.phone_number_id)
  );
  const hasMeta = Boolean(inst.whatsapp_token && inst.phone_number_id);
  const senderMode = inferSenderMode(inst);
  return senderMode === "shared" || hasGupshup || hasMeta;
}

function formatTimestamp(dateStr) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const time = d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return `${formatDate(dateStr)} ${time}`;
  } catch {
    return String(dateStr);
  }
}

export default function GlobalAdminDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("tenants");

  // Tenants & platform overview
  const [platformStats, setPlatformStats] = useState(null);
  const [institutes, setInstitutes] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");

  // Analytics tab state
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Audit log tab state
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditWarning, setAuditWarning] = useState("");
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditInstituteFilter, setAuditInstituteFilter] = useState("");

  // Demo requests tab state
  const [demoRequests, setDemoRequests] = useState([]);
  const [demoWarning, setDemoWarning] = useState("");
  const [loadingDemos, setLoadingDemos] = useState(false);
  const [onboardingLeadId, setOnboardingLeadId] = useState(null);
  const [showLogDemoModal, setShowLogDemoModal] = useState(false);
  const [demoForm, setDemoForm] = useState(EMPTY_DEMO_FORM);
  const [savingDemo, setSavingDemo] = useState(false);

  // Operator WhatsApp bot numbers
  const [operatorNumbers, setOperatorNumbers] = useState([]);
  const [loadingOperator, setLoadingOperator] = useState(false);
  const [operatorWarning, setOperatorWarning] = useState("");
  const [operatorForm, setOperatorForm] = useState({ phone: "", label: "" });
  const [savingOperator, setSavingOperator] = useState(false);
  const [removingOperatorId, setRemovingOperatorId] = useState(null);

  // Onboard New Institute Modal
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [onboardForm, setOnboardForm] = useState(emptyOnboardForm);
  const [onboarding, setOnboarding] = useState(false);
  const [onboardError, setOnboardError] = useState("");

  // Edit Plan, Limit & Billing Cycle Modal
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [selectedInstForQuota, setSelectedInstForQuota] = useState(null);
  const [quotaForm, setQuotaForm] = useState({
    plan_tier: "starter",
    msg_limit_override: "",
    messages_sent_this_month: "",
    current_period_start: "",
    current_period_end: "",
    auto_renew: true,
    billing_status: "active",
    trial_ends_at: "",
  });
  const [savingQuota, setSavingQuota] = useState(false);

  // Contact & Operator Notes Modal
  const [contactModalInst, setContactModalInst] = useState(null);
  const [contactForm, setContactForm] = useState({
    contact_person: "",
    contact_email: "",
    contact_whatsapp: "",
    contact_phone: "",
    address: "",
    operator_notes: "",
  });
  const [savingContact, setSavingContact] = useState(false);

  // Payments & Billing Ledger State
  const [payments, setPayments] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState({
    totalCollectedPaise: 0,
    monthCollectedPaise: 0,
    pendingCount: 0,
  });
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentInstituteFilter, setPaymentInstituteFilter] = useState("");
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState(() => {
    const today = todayIso();
    return {
      institute_id: "",
      plan_tier: "starter",
      amount_inr: "14999",
      payment_method: "upi",
      reference_no: "",
      status: "paid",
      billing_period_start: today,
      billing_period_end: advanceBillingYear(today),
      msg_limit_override: "",
      renew_cycle: true,
      reset_usage: true,
      auto_renew: true,
      notes: "",
    };
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [markingPaymentId, setMarkingPaymentId] = useState(null);
  const [quickRenewingId, setQuickRenewingId] = useState(null);

  // Provider Credentials Modal (Gupshup + Meta)
  const [metaModalInst, setMetaModalInst] = useState(null);
  const [metaForm, setMetaForm] = useState({
    whatsapp_sender_mode: "shared",
    whatsapp_provider: "gupshup",
    gupshup_api_key: "",
    gupshup_app_name: "",
    gupshup_app_id: "",
    gupshup_source_number: "",
    phone_number_id: "",
    whatsapp_token: "",
  });
  const [savingMeta, setSavingMeta] = useState(false);

  // Delivery & Quota Alerts Tab State
  const [alerts, setAlerts] = useState([]);
  const [unresolvedAlertsCount, setUnresolvedAlertsCount] = useState(0);
  const [loadingAlerts, setLoadingAlerts] = useState(false);

  // Generated Invite / Setup Link Modal
  const [inviteResultModal, setInviteResultModal] = useState(null);
  const [generatingInviteId, setGeneratingInviteId] = useState(null);

  // Link copy feedback state & Suspend / Permanent Purge confirm modals
  const [copiedId, setCopiedId] = useState(null);
  const [suspendModalInst, setSuspendModalInst] = useState(null);
  const [suspending, setSuspending] = useState(false);
  const [purgeModalInst, setPurgeModalInst] = useState(null);
  const [purgeConfirmSlug, setPurgeConfirmSlug] = useState("");
  const [purging, setPurging] = useState(false);

  const fetchOperatorNumbers = useCallback(async () => {
    setLoadingOperator(true);
    setOperatorWarning("");
    try {
      const res = await fetch("/api/admin/whatsapp-numbers");
      const json = await res.json();
      if (json.success) {
        setOperatorNumbers(json.numbers || []);
      } else {
        setOperatorWarning(json.error || "Unable to load operator numbers");
      }
    } catch (err) {
      setOperatorWarning(err.message || "Unable to load operator numbers");
    } finally {
      setLoadingOperator(false);
    }
  }, []);

  async function handleAddOperatorNumber(e) {
    e.preventDefault();
    if (!operatorForm.phone.trim()) {
      toast.error("Enter a phone number");
      return;
    }
    setSavingOperator(true);
    try {
      const res = await fetch("/api/admin/whatsapp-numbers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operatorForm),
      });
      const json = await res.json();
      if (json.success) {
        setOperatorForm({ phone: "", label: "" });
        fetchOperatorNumbers();
        toast.success("Number added to the verified list");
      } else {
        toast.error(json.error || "Could not add the number");
      }
    } catch (err) {
      toast.error(err.message || "Could not add the number");
    } finally {
      setSavingOperator(false);
    }
  }

  async function handleRemoveOperatorNumber(entry) {
    if (removingOperatorId) return;
    setRemovingOperatorId(entry.id);
    try {
      const res = await fetch(`/api/admin/whatsapp-numbers?id=${encodeURIComponent(entry.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        fetchOperatorNumbers();
        toast.success("Number removed");
      } else {
        toast.error(json.error || "Could not remove the number");
      }
    } catch (err) {
      toast.error(err.message || "Could not remove the number");
    } finally {
      setRemovingOperatorId(null);
    }
  }

  const fetchInstitutes = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/institutes?stats=true");
      const json = await res.json();
      if (json.success && json.institutes) {
        setInstitutes(json.institutes);
        setPlatformStats(json.platform);
      } else if (json.data) {
        setInstitutes(json.data);
      } else {
        toast.error(json.error || "Failed to load institutes");
      }
    } catch (err) {
      toast.error(err.message || "Failed to load institutes");
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const res = await fetch("/api/admin/analytics");
      const json = await res.json();
      if (json.success && json.analytics) {
        setAnalytics(json.analytics);
      } else if (json.error) {
        toast.error(json.error);
      }
    } catch (err) {
      toast.error(err.message || "Failed to load analytics");
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async (instId = "") => {
    setLoadingAudit(true);
    setAuditWarning("");
    try {
      const params = new URLSearchParams({ limit: "60" });
      if (instId) params.set("institute_id", instId);
      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setAuditLogs(json.logs || []);
        if (json.warning) setAuditWarning(json.warning);
      } else {
        setAuditWarning(json.error || "Unable to fetch audit log");
      }
    } catch (err) {
      setAuditWarning(err.message || "Unable to fetch audit log");
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  const fetchDemoRequests = useCallback(async () => {
    setLoadingDemos(true);
    setDemoWarning("");
    try {
      const res = await fetch("/api/demo-requests");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDemoWarning(json.error || "Unable to load enquiries");
        setDemoRequests([]);
      } else {
        setDemoRequests(json.data || []);
      }
    } catch (err) {
      setDemoWarning(err.message || "Unable to load enquiries");
    } finally {
      setLoadingDemos(false);
    }
  }, []);

  const fetchPayments = useCallback(async (instId = "") => {
    setLoadingPayments(true);
    try {
      const params = new URLSearchParams({ limit: "120" });
      if (instId) params.set("institute_id", instId);
      const res = await fetch(`/api/admin/payments?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setPayments(json.payments || []);
        if (json.summary) setPaymentSummary(json.summary);
      } else if (json.error) {
        toast.error(json.error);
      }
    } catch (err) {
      toast.error(err.message || "Unable to load payment records");
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    setLoadingAlerts(true);
    try {
      const res = await fetch("/api/admin/alerts?limit=100");
      const json = await res.json();
      if (json.success) {
        setAlerts(json.alerts || []);
        setUnresolvedAlertsCount(json.unresolvedCount || 0);
      } else {
        toast.error(json.error || "Failed to load alerts");
      }
    } catch (err) {
      toast.error(err.message || "Failed to load alerts");
    } finally {
      setLoadingAlerts(false);
    }
  }, []);

  // Same dialog keyboard contract as the institute ledger.
  useDialogKeys(Boolean(showQuotaModal && selectedInstForQuota), () => setShowQuotaModal(false));
  useDialogKeys(Boolean(contactModalInst), () => setContactModalInst(null));
  useDialogKeys(showPaymentModal, () => setShowPaymentModal(false));
  useDialogKeys(Boolean(inviteResultModal), () => setInviteResultModal(null));
  useDialogKeys(Boolean(metaModalInst), () => setMetaModalInst(null));
  useDialogKeys(showLogDemoModal, () => setShowLogDemoModal(false));
  useDialogKeys(Boolean(suspendModalInst), () => setSuspendModalInst(null));
  useDialogKeys(Boolean(purgeModalInst), () => {
    setPurgeModalInst(null);
    setPurgeConfirmSlug("");
  });

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace("/login");
        return;
      }

      const res = await fetch("/api/auth/profile", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) {
        router.replace("/login");
        return;
      }

      const data = await res.json();
      if (data.role !== "global_admin") {
        router.replace(data.role === "teacher" ? "/teacher" : "/dashboard");
        return;
      }

      setProfile(data.profile);
      setLoading(false);
      fetchInstitutes();
      fetchAnalytics();
      fetchDemoRequests();
      fetchAuditLogs("");
      fetchPayments("");
      fetchAlerts();
      fetchOperatorNumbers();
    }
    init();
  }, [router, fetchInstitutes, fetchAnalytics, fetchDemoRequests, fetchAuditLogs, fetchPayments, fetchAlerts, fetchOperatorNumbers]);

  async function handleOnboardSubmit(form) {
    setOnboarding(true);
    setOnboardError("");

    try {
      const res = await fetch("/api/admin/institutes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const json = await res.json();
      if (json.success) {
        setShowOnboardModal(false);
        setOnboardForm(emptyOnboardForm());
        fetchInstitutes();
        fetchAnalytics();
        if (json.inviteLink) {
          const shareDigits = normalizePhone(form.contact_whatsapp || form.contact_phone || "");
          const shareText = encodeURIComponent(
            `Hello, here is your portal setup link for ${json.institute?.name}: ${json.inviteLink}`
          );
          setInviteResultModal({
            instituteName: json.institute?.name || "Institute",
            email: form.email,
            link: json.inviteLink,
            whatsappShareUrl: shareDigits
              ? `https://wa.me/${shareDigits}?text=${shareText}`
              : `https://wa.me/?text=${shareText}`,
          });
        }
        toast.success(json.message || "Institute onboarded successfully.");
        return json;
      }
      const message = json.error || "Onboarding failed";
      setOnboardError(message);
      throw new Error(message);
    } catch (err) {
      setOnboardError(err.message || "An unexpected error occurred");
      throw err;
    } finally {
      setOnboarding(false);
    }
  }

  function openQuotaModal(inst) {
    const today = todayIso();
    const start = inst.current_period_start ? String(inst.current_period_start).slice(0, 10) : today;
    const end = inst.current_period_end
      ? String(inst.current_period_end).slice(0, 10)
      : advanceBillingYear(start);

    setSelectedInstForQuota(inst);
    setQuotaForm({
      plan_tier: inst.plan_tier || "starter",
      msg_limit_override:
        inst.msg_limit_override !== null && inst.msg_limit_override !== undefined
          ? String(inst.msg_limit_override)
          : "",
      messages_sent_this_month: String(getEffectiveUsedForCurrentMonth(inst)),
      current_period_start: start,
      current_period_end: end,
      auto_renew: inst.auto_renew !== false,
      billing_status: inst.billing_status || "active",
      trial_ends_at: inst.trial_ends_at ? String(inst.trial_ends_at).slice(0, 10) : "",
    });
    setShowQuotaModal(true);
  }

  function openContactModal(inst) {
    const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
    setContactModalInst(inst);
    setContactForm({
      contact_person: inst.contact_person || adminProfile?.full_name || "",
      contact_email: inst.contact_email || adminProfile?.email || "",
      contact_whatsapp: inst.contact_whatsapp || inst.contact_phone || "",
      contact_phone: inst.contact_phone || "",
      address: inst.address || "",
      operator_notes: inst.operator_notes || "",
    });
  }

  function buildPaymentFormForInstitute(targetInst) {
    const tier = targetInst?.plan_tier || "starter";
    const defaultPrice = getPlanDetails(tier).price_inr ?? 14999;
    const today = todayIso();
    const start =
      targetInst?.current_period_end && targetInst.current_period_end >= today
        ? String(targetInst.current_period_end).slice(0, 10)
        : today;
    const end = advanceBillingYear(start, targetInst?.billing_anchor_day);

    return {
      institute_id: targetInst?.id || "",
      plan_tier: tier,
      amount_inr: String(defaultPrice),
      payment_method: "upi",
      reference_no: "",
      status: "paid",
      billing_period_start: start,
      billing_period_end: end,
      msg_limit_override:
        targetInst?.msg_limit_override !== null && targetInst?.msg_limit_override !== undefined
          ? String(targetInst.msg_limit_override)
          : "",
      renew_cycle: true,
      reset_usage: true,
      auto_renew: targetInst ? targetInst.auto_renew !== false : true,
      notes: "",
    };
  }

  function openPaymentModal(inst = null) {
    const targetInst = inst || institutes[0] || null;
    setPaymentForm(buildPaymentFormForInstitute(targetInst));
    setShowPaymentModal(true);
  }

  async function handleSaveQuota(e, action = null) {
    if (e) e.preventDefault();
    if (!selectedInstForQuota) return;
    setSavingQuota(true);

    try {
      const payload = action
        ? {
            plan_tier: quotaForm.plan_tier,
            msg_limit_override:
              quotaForm.msg_limit_override === "" ? null : quotaForm.msg_limit_override,
            ...(action === "renew_now" ? { auto_renew: quotaForm.auto_renew } : {}),
            action,
          }
        : {
            plan_tier: quotaForm.plan_tier,
            msg_limit_override:
              quotaForm.msg_limit_override === "" ? null : quotaForm.msg_limit_override,
            messages_sent_this_month:
              quotaForm.messages_sent_this_month === ""
                ? undefined
                : quotaForm.messages_sent_this_month,
            current_period_start: quotaForm.current_period_start || null,
            current_period_end: quotaForm.current_period_end || null,
            auto_renew: quotaForm.auto_renew,
            billing_status: quotaForm.billing_status,
            trial_ends_at: quotaForm.trial_ends_at || null,
          };

      const res = await fetch(`/api/admin/institutes/${selectedInstForQuota.id}/quota`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success) {
        setShowQuotaModal(false);
        fetchInstitutes();
        fetchAnalytics();
        fetchAuditLogs(auditInstituteFilter);
        fetchAlerts();
        toast.success(json.message || "WhatsApp quota & billing cycle updated.");
      } else {
        toast.error(json.error || "Failed to update quota");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingQuota(false);
    }
  }

  async function handleSaveContact(e) {
    e.preventDefault();
    if (!contactModalInst) return;
    setSavingContact(true);

    try {
      const res = await fetch("/api/admin/institutes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: contactModalInst.id,
          ...contactForm,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setContactModalInst(null);
        fetchInstitutes();
        toast.success(`Contact details saved for ${contactModalInst.name}.`);
      } else {
        toast.error(json.error || "Failed to save contact details");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingContact(false);
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    setSavingPayment(true);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(paymentForm),
      });
      const json = await res.json();
      if (json.success) {
        setShowPaymentModal(false);
        fetchPayments(paymentInstituteFilter);
        fetchInstitutes();
        fetchAnalytics();
        fetchAuditLogs(auditInstituteFilter);
        toast.success(json.message || "Payment recorded.");
      } else {
        toast.error(json.error || "Failed to record payment");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleUpdatePaymentStatus(payment, nextStatus) {
    if (markingPaymentId) return;
    setMarkingPaymentId(payment.id);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: payment.id, status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        fetchPayments(paymentInstituteFilter);
        fetchAnalytics();
        fetchInstitutes();
        toast.success(`Payment marked ${nextStatus}.`);
      } else {
        toast.error(json.error || "Update failed");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setMarkingPaymentId(null);
    }
  }

  function openProviderModal(inst) {
    const mode = inferSenderMode(inst);
    const hasMetaOnly = Boolean(
      (inst.whatsapp_token || inst.phone_number_id) && !inst.gupshup_app_name
    );
    setMetaModalInst(inst);
    setMetaForm({
      whatsapp_sender_mode: mode,
      whatsapp_provider:
        mode === "custom"
          ? inst.whatsapp_provider || (hasMetaOnly ? "meta" : "gupshup")
          : hasMetaOnly
          ? "meta"
          : "gupshup",
      gupshup_api_key: "",
      gupshup_app_name: inst.gupshup_app_name || "",
      gupshup_app_id: inst.gupshup_app_id || "",
      gupshup_source_number: inst.gupshup_source_number || "",
      phone_number_id: inst.phone_number_id || "",
      whatsapp_token: "",
    });
  }

  async function handleSaveMetaCredentials(e) {
    e.preventDefault();
    if (!metaModalInst) return;
    setSavingMeta(true);

    try {
      const payload = {
        id: metaModalInst.id,
        whatsapp_sender_mode: metaForm.whatsapp_sender_mode,
        whatsapp_provider: metaForm.whatsapp_provider,
      };
      if (metaForm.whatsapp_sender_mode === "custom") {
        payload.gupshup_app_name = metaForm.gupshup_app_name.trim() || null;
        payload.gupshup_app_id = metaForm.gupshup_app_id.trim() || null;
        payload.gupshup_source_number = metaForm.gupshup_source_number.trim() || null;
        payload.phone_number_id = metaForm.phone_number_id.trim() || null;
        if (metaForm.gupshup_api_key.trim() !== "") {
          payload.gupshup_api_key = metaForm.gupshup_api_key.trim();
        }
        if (metaForm.whatsapp_token.trim() !== "") {
          payload.whatsapp_token = metaForm.whatsapp_token.trim();
        }
      }

      const res = await fetch("/api/admin/institutes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success) {
        setMetaModalInst(null);
        fetchInstitutes();
        toast.success(`WhatsApp gateway updated for ${metaModalInst.name}.`);
      } else {
        toast.error(json.error || "Failed to update WhatsApp gateway credentials");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleGenerateInviteLink(inst, sendEmail = false) {
    setGeneratingInviteId(inst.id);
    try {
      const res = await fetch(`/api/admin/institutes/${inst.id}/invite-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_email: sendEmail }),
      });
      const json = await res.json();
      if (json.success && json.link) {
        setInviteResultModal({
          instituteName: inst.name,
          email: json.email,
          link: json.link,
          whatsappShareUrl: json.whatsappShareUrl,
        });
        navigator?.clipboard?.writeText?.(json.link);
        toast.success(
          sendEmail ? `Setup link emailed to ${json.email} & copied.` : "One-click admin setup link copied!"
        );
      } else {
        toast.error(json.error || "Could not generate setup link");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGeneratingInviteId(null);
    }
  }

  async function handleResolveAlert(alertId = null, resolveAll = false) {
    try {
      const res = await fetch("/api/admin/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resolveAll ? { resolve_all: true } : { id: alertId }),
      });
      const json = await res.json();
      if (json.success) {
        fetchAlerts();
        fetchInstitutes();
        toast.success(resolveAll ? "All alerts resolved." : "Alert marked resolved.");
      } else {
        toast.error(json.error || "Failed to resolve alert");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function executeToggleInstitute(institute) {
    setSuspending(true);
    try {
      const res = await fetch("/api/admin/institutes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: institute.id,
          is_active: !institute.is_active,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setSuspendModalInst(null);
        fetchInstitutes();
        fetchAnalytics();
        toast.success(`${institute.name} is now ${!institute.is_active ? "active" : "suspended"}.`);
      } else {
        toast.error(json.error || "Action failed");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSuspending(false);
    }
  }

  async function handleUpdateDemoStatus(lead, nextStatus) {
    try {
      const res = await fetch("/api/demo-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lead.id, status: nextStatus }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not update enquiry status");
        return;
      }
      setDemoRequests((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, status: nextStatus } : item))
      );
      toast.success(`Enquiry marked ${nextStatus}.`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleCreateDemoLead(e) {
    e.preventDefault();
    setSavingDemo(true);
    try {
      const res = await fetch("/api/demo-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demoForm),
      });
      const json = await res.json();
      if (json.success) {
        setShowLogDemoModal(false);
        setDemoForm(EMPTY_DEMO_FORM);
        fetchDemoRequests();
        toast.success("Demo request recorded.");
      } else {
        toast.error(json.error || "Failed to save demo request");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingDemo(false);
    }
  }

  function handleConvertDemoToOnboard(lead) {
    const planMatch = String(lead.notes || "").match(/Plan interest:\s*(starter|growth|pro)\b/i);
    setOnboardForm({
      ...emptyOnboardForm(),
      name: lead.institute_name || "",
      admin_name: lead.contact_name || "",
      contact_person: lead.contact_name || "",
      email: lead.contact_email || "",
      contact_email: lead.contact_email || "",
      contact_phone: lead.contact_phone || "",
      contact_whatsapp: lead.contact_phone || "",
      plan_tier: planMatch ? planMatch[1].toLowerCase() : "starter",
      operator_notes: lead.notes || "",
    });
    setOnboardError("");
    setShowOnboardModal(true);
  }

  async function handleOneClickOnboard(lead) {
    if (!lead.contact_email?.trim()) {
      toast.info("Add an email address to onboard this institute.");
      handleConvertDemoToOnboard(lead);
      return;
    }

    setOnboardingLeadId(lead.id);
    try {
      const res = await fetch("/api/demo-requests/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enquiry_id: lead.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.code === "EMAIL_REQUIRED") {
          toast.info(json.error);
          handleConvertDemoToOnboard(lead);
          return;
        }
        toast.error(json.error || "Could not onboard institute");
        return;
      }

      setDemoRequests((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, status: "converted" } : item))
      );
      fetchInstitutes();
      toast.success(json.message || `${lead.institute_name} onboarded.`);
      setInviteResultModal({
        instituteName: lead.institute_name,
        email: json.email,
        link: json.link,
        whatsappShareUrl: json.whatsappShareUrl,
      });
    } catch (err) {
      toast.error(err.message || "Could not onboard institute");
    } finally {
      setOnboardingLeadId(null);
    }
  }

  async function handlePermanentPurge(e) {
    e.preventDefault();
    if (!purgeModalInst || purgeConfirmSlug.trim() !== purgeModalInst.slug) return;
    setPurging(true);
    try {
      const res = await fetch(`/api/admin/institutes/${purgeModalInst.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm_slug: purgeConfirmSlug.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Could not permanently purge institute");
        return;
      }
      toast.success(json.message || `Permanently deleted ${purgeModalInst.name}.`);
      setPurgeModalInst(null);
      setPurgeConfirmSlug("");
      fetchInstitutes();
    } catch (err) {
      toast.error(err.message || "Could not permanently purge institute");
    } finally {
      setPurging(false);
    }
  }

  function handleCopyLoginLink(inst) {
    const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const path = adminProfile?.password_changed === false ? "/setup-password" : "/login";
    const fullUrl = `${origin}${path}`;

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(fullUrl);
      setCopiedId(inst.id);
      toast.success(`Copied portal login URL (${path})`);
      setTimeout(() => setCopiedId(null), 2500);
    } else {
      toast.info(`Login link: ${fullUrl}`);
    }
  }

  function handleCopyText(value, label) {
    if (!value) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value);
      toast.success(`Copied ${label}`);
    }
  }

  const instituteNameById = institutes.reduce((acc, inst) => {
    acc[inst.id] = inst.name;
    return acc;
  }, {});

  async function handleQuickRenew(inst) {
    const plan = getPlanDetails(inst.plan_tier || "starter");
    const today = todayIso();
    const baseStart =
      inst.current_period_end && inst.current_period_end > today
        ? inst.current_period_end
        : today;
    const nextEnd = advanceBillingYear(baseStart);
    setQuickRenewingId(inst.id);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institute_id: inst.id,
          plan_tier: inst.plan_tier || "starter",
          amount_inr: String(plan.price_inr || 14999),
          payment_method: "upi",
          status: "paid",
          billing_period_start: today,
          billing_period_end: nextEnd,
          renew_cycle: true,
          reset_usage: true,
          auto_renew: true,
          notes: "Quick 1-year renewal",
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Renewed ${inst.name} for 1 year (until ${nextEnd})`);
        fetchInstitutes();
        fetchPayments();
      } else {
        toast.error(json.error || "Quick renewal failed");
      }
    } catch (err) {
      toast.error(err.message || "Quick renewal failed");
    } finally {
      setQuickRenewingId(null);
    }
  }

  function openRenewalWhatsApp(inst) {
    const raw = inst.contact_whatsapp || inst.contact_phone || "";
    const normalized = normalizePhone(raw);
    if (!normalized || normalized.length < 10) {
      toast.error("No WhatsApp or phone number saved on this institute");
      return;
    }
    const plan = getPlanDetails(inst.plan_tier || "starter");
    const limit = resolveEffectiveLimit(inst);
    const used = getEffectiveUsedForCurrentMonth(inst);
    const remaining = Math.max(0, limit - used);
    const endLabel = inst.current_period_end ? formatDate(inst.current_period_end) : "soon";
    const text = [
      `Hi ${inst.contact_person || inst.name} team,`,
      `This is a quick reminder for your ${BRAND_FACTS.name} ${plan.name} plan (${inst.name}).`,
      `Renewal date: ${endLabel}`,
      `Credits remaining: ${remaining.toLocaleString("en-IN")} / ${limit.toLocaleString("en-IN")}`,
      `Reply here whenever you are ready to renew for the next year.`,
    ].join("\n");
    window.open(
      `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  const nowMsForFilter = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  const filteredInstitutes = institutes.filter((inst) => {
    const query = search.trim().toLowerCase();
    const adminEmail = inst.profiles?.find((p) => p.role === "institute_admin")?.email || "";
    const matchesSearch =
      !query ||
      inst.name?.toLowerCase().includes(query) ||
      inst.slug?.toLowerCase().includes(query) ||
      adminEmail.toLowerCase().includes(query);

    const hasCreds = hasWhatsAppCredentials(inst);
    const endMs = inst.current_period_end ? Date.parse(inst.current_period_end) : NaN;
    const isRenewingSoon =
      inst.is_active && !Number.isNaN(endMs) && endMs <= nowMsForFilter + thirtyDaysMs;
    const limit = resolveEffectiveLimit(inst);
    const used = getEffectiveUsedForCurrentMonth(inst);
    const isNearQuota = limit > 0 && used / limit >= 0.8;

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && inst.is_active) ||
      (statusFilter === "renewing_soon" && isRenewingSoon) ||
      (statusFilter === "near_quota" && isNearQuota) ||
      (statusFilter === "suspended" && !inst.is_active) ||
      (statusFilter === "dormant" && inst.isDormant) ||
      (statusFilter === "no_creds" && !hasCreds);

    const matchesTier = tierFilter === "all" || (inst.plan_tier || "starter") === tierFilter;

    return matchesSearch && matchesStatus && matchesTier;
  });

  const totalTenants = platformStats?.totalInstitutes ?? institutes.length;
  const activeTenants = platformStats?.activeInstitutes ?? institutes.filter((i) => i.is_active).length;
  const dormantTenants = platformStats?.dormantInstitutes ?? 0;
  const totalPlatformStudents = platformStats?.totalStudents ?? 0;
  const totalPlatformTeachers = platformStats?.totalTeachers ?? 0;
  const messagesThisMonth = platformStats?.messagesThisMonth ?? 0;
  const messagesPrevMonth = platformStats?.messagesPrevMonth ?? 0;

  let msgGrowth = 0;
  if (messagesPrevMonth > 0) {
    msgGrowth = Math.round(((messagesThisMonth - messagesPrevMonth) / messagesPrevMonth) * 100);
  }

  const totalMRR = institutes
    .filter((i) => i.is_active)
    .reduce((acc, i) => {
      const tier = i.plan_tier || "starter";
      return acc + (getPlanDetails(tier).price_inr || 0);
    }, 0);

  const newDemoCount = demoRequests.filter((d) => d.status === "new").length;
  const needsCredsTenants = institutes.filter((inst) => !hasWhatsAppCredentials(inst)).length;

  if (loading) {
    return <PortalSkeleton label="Loading platform ledger" tiles={4} />;
  }

  return (
    <>
    <PortalShell
      profile={profile}
      institute={{ name: `${BRAND_FACTS.name} Control` }}
      navItems={TABS.map((tab) => ({
        id: tab.id,
        label: tab.label,
        icon: tab.icon,
        count:
          tab.id === "tenants"
            ? institutes.length
            : tab.id === "alerts"
            ? unresolvedAlertsCount
            : tab.id === "demos"
            ? newDemoCount
            : undefined,
        warn: tab.id === "alerts" && unresolvedAlertsCount > 0,
      }))}
      primaryIds={["tenants", "payments", "alerts", "analytics"]}
      mobileIds={["tenants", "payments", "alerts"]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      statusStrip={`Platform Admin · ${activeTenants} of ${totalTenants} institutes active · ${messagesThisMonth.toLocaleString(
        "en-IN"
      )} messages this month`}
      railFooter={
        <button
          type="button"
          onClick={() => {
            fetchInstitutes();
            fetchAnalytics();
            fetchDemoRequests();
            fetchAuditLogs(auditInstituteFilter);
            fetchPayments(paymentInstituteFilter);
            fetchAlerts();
            fetchOperatorNumbers();
            toast.info("Platform data refreshed");
          }}
          className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-light/15 px-3 text-xs font-semibold text-light hover:bg-surface-2"
        >
          Refresh platform data
        </button>
      }
    >
        {/* ============================================================ */}
        {/* TAB 1: TENANTS LEDGER                                        */}
        {/* ============================================================ */}
        {activeTab === "tenants" && (
          <section
            id="admin-tabpanel-tenants"
            className="space-y-5"
          >
            <PageHeader
              eyebrow="Global operator"
              title="Tenants"
              sentence="Every institute, plan, quota, and sender on the platform."
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => {
                      fetchInstitutes();
                      fetchAnalytics();
                      fetchDemoRequests();
                      fetchAuditLogs(auditInstituteFilter);
                      fetchPayments(paymentInstituteFilter);
                      fetchAlerts();
                      fetchOperatorNumbers();
                      toast.info("Platform data refreshed");
                    }}
                    className="btn-secondary"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnboardForm(emptyOnboardForm());
                      setOnboardError("");
                      setShowOnboardModal(true);
                    }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-light px-5 text-sm font-semibold text-deep hover:bg-light/90"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Onboard institute</span>
                  </button>
                </>
              }
            />

            <section aria-label="Platform ledger" className="space-y-3">
              <LedgerStrip
                items={[
                  {
                    label: "Active tenants",
                    value: activeTenants.toLocaleString("en-IN"),
                    hint: `of ${totalTenants} institutes`,
                  },
                  {
                    label: "Messages this month",
                    value: messagesThisMonth.toLocaleString("en-IN"),
                    hint:
                      messagesPrevMonth > 0
                        ? `${msgGrowth > 0 ? "+" : ""}${msgGrowth}% vs last month`
                        : "No last-month data yet",
                  },
                  {
                    label: "Unresolved alerts",
                    value: unresolvedAlertsCount.toLocaleString("en-IN"),
                    tone: unresolvedAlertsCount > 0 ? "danger" : undefined,
                    hint: unresolvedAlertsCount > 0 ? "Needs review" : "All clear",
                  },
                  {
                    label: "New enquiries",
                    value: newDemoCount.toLocaleString("en-IN"),
                    hint: `${totalPlatformStudents.toLocaleString("en-IN")} students platform wide`,
                  },
                ]}
              />
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Review alerts", tab: "alerts" },
                  { label: "Enquiries", tab: "demos" },
                  { label: "Payments", tab: "payments" },
                ].map((link) => (
                  <button
                    key={link.tab}
                    type="button"
                    onClick={() => setActiveTab(link.tab)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 px-4 text-[13px] font-medium text-light-muted hover:bg-surface-2 hover:text-light"
                  >
                    {link.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Search + Status/Tier Filter Toolbar */}
            <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-light-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-label="Filter institutes by name, slug, or admin email"
                    placeholder="Filter by name, slug, or admin email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="field !pl-10"
                  />
                </div>

                <select
                  aria-label="Filter by plan tier"
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="field sm:w-40"
                >
                  <option value="all">All tiers</option>
                  <option value="starter">Starter</option>
                  <option value="growth">Growth</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise (legacy)</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {TENANT_FILTERS.map((f) => {
                  const active = statusFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold ${
                        active
                          ? "border-accent bg-accent text-deep"
                          : "border-light/15 bg-surface-1 text-light-muted hover:border-light/30 hover:text-light"
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Hairline Ledger Table */}
            <div className="hidden md:block">
              <div className="overflow-x-auto border-y border-light/10">
                <table className="w-full min-w-[1140px] table-fixed border-collapse text-left">
                  <colgroup>
                    <col className="w-[220px]" />
                    <col className="w-[240px]" />
                    <col className="w-[230px]" />
                    <col className="w-[170px]" />
                    <col className="w-[110px]" />
                    <col className="w-[130px]" />
                  </colgroup>
                  <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                    <tr>
                      <th className="px-3 py-3.5 font-semibold">Institute &amp; slug</th>
                      <th className="px-3 py-3.5 font-semibold">Director &amp; access</th>
                      <th className="px-3 py-3.5 font-semibold">Plan &amp; yearly credits</th>
                      <th className="px-3 py-3.5 font-semibold">WhatsApp API</th>
                      <th className="px-3 py-3.5 text-center font-semibold">Status</th>
                      <th className="px-3 py-3.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light/10 text-sm">
                    {filteredInstitutes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-[13px] text-light-muted">
                          {institutes.length === 0
                            ? 'No institutes registered yet. Click "Onboard Institute" to provision the first tenant.'
                            : "No institutes match the current search or filter."}
                        </td>
                      </tr>
                    ) : (
                      filteredInstitutes.map((inst) => {
                        const hasGupshup = Boolean(
                          inst.gupshup_api_key && inst.gupshup_app_name && (inst.gupshup_source_number || inst.phone_number_id)
                        );
                        const hasMeta = Boolean(inst.whatsapp_token && inst.phone_number_id);
                        const senderMode = inferSenderMode(inst);
                        const hasWhatsApp = senderMode === "shared" || hasGupshup || hasMeta;
                        const activeProviderLabel =
                          senderMode === "shared"
                            ? BRAND_FACTS.name
                            : hasGupshup
                            ? "Own: Gupshup"
                            : hasMeta
                            ? "Own: Meta"
                            : "Needs setup";
                        const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
                        const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
                        const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);

                        const effectiveLimit =
                          inst.effectiveLimit ?? resolveEffectiveLimit(inst);
                        const used = getEffectiveUsedForCurrentMonth(inst);
                        const leftover = inst.remaining ?? Math.max(0, effectiveLimit - used);
                        const usagePct =
                          effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 100;

                        const barColor =
                          usagePct >= 100
                            ? "bg-danger"
                            : usagePct >= 80
                            ? "bg-light-muted"
                            : "bg-accent";

                        const isCopied = copiedId === inst.id;

                        return (
                          <tr key={inst.id} className="hover:bg-surface-2/70">
                            <td className="px-3 py-4 align-middle">
                              <div className="flex items-center gap-2.5">
                                {inst.logo_url ? (
                                  <img
                                    src={inst.logo_url}
                                    alt=""
                                    className="h-9 w-9 shrink-0 rounded-md border border-light/10 bg-deep object-contain p-0.5"
                                  />
                                ) : (
                                  <div
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-light/15 text-sm font-extrabold"
                                    style={{
                                      backgroundColor: inst.banner_color || "#21CF44",
                                      color: getContrastInk(inst.banner_color || "#21CF44"),
                                    }}
                                  >
                                    {inst.name?.[0] || "I"}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="max-w-[240px] truncate text-[15px] font-semibold leading-snug text-light">
                                    {inst.name}
                                  </div>
                                  <div className="tnum mt-0.5 truncate text-xs text-light-muted">
                                    {inst.slug}
                                  </div>
                                  <div className="tnum text-xs text-light-muted">
                                    {batchCount} batches · {studentCount} students
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-4 align-middle">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="tnum min-w-0 flex-1 truncate text-[13px] text-light"
                                  title={inst.contact_email || adminProfile?.email || "Unassigned"}
                                >
                                  {inst.contact_email || adminProfile?.email || "Unassigned"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyLoginLink(inst)}
                                  title="Copy Portal Login URL"
                                  aria-label={`Copy Portal Login URL for ${inst.name}`}
                                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-light" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateInviteLink(inst, false)}
                                  disabled={generatingInviteId === inst.id}
                                  title="Generate & Copy 1-Click Admin Password Setup Link"
                                  aria-label={`Generate setup invite link for ${inst.name}`}
                                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-accent hover:bg-accent-soft disabled:opacity-50"
                                >
                                  <Link2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-light-muted">
                                {inst.contact_person && (
                                  <span className="text-light font-medium">{inst.contact_person}</span>
                                )}
                                {(inst.contact_whatsapp || inst.contact_phone) && (
                                  <a
                                    href={`https://wa.me/${normalizePhone(inst.contact_whatsapp || inst.contact_phone)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tnum text-light hover:underline inline-flex items-center gap-0.5"
                                    title="Message contact on WhatsApp"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    {inst.contact_whatsapp || inst.contact_phone}
                                  </a>
                                )}
                                {!inst.contact_whatsapp && !inst.contact_phone && (
                                  <span className="text-light-subtle tnum">
                                    Since {formatDate(inst.created_at)}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="min-w-[230px] px-3 py-4 align-middle">
                              <div className="mb-1.5 flex items-center justify-between gap-3">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-semibold capitalize text-light">
                                    {inst.plan_tier || "starter"}
                                  </span>
                                  {inst.msg_limit_override !== null &&
                                    inst.msg_limit_override !== undefined && (
                                      <span className="text-xs text-light-muted">(Custom)</span>
                                    )}
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                      inst.billing_status === "stopped" || inst.billing_status === "paused"
                                        ? "border-danger/25 bg-danger-soft text-danger"
                                        : inst.billing_status === "trial" || inst.auto_renew === false
                                        ? "border-light/15 bg-surface-2 text-light-muted"
                                        : "border-accent/25 bg-accent-soft text-accent"
                                    }`}
                                  >
                                    {inst.billing_status === "stopped"
                                      ? "Stopped"
                                      : inst.billing_status === "paused"
                                      ? "Paused"
                                      : inst.billing_status === "trial"
                                      ? "Trial"
                                      : inst.auto_renew === false
                                      ? "Manual"
                                      : "Auto-Renew"}
                                  </span>
                                </span>
                              </div>
                              {effectiveLimit > 0 ? (
                                <>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                                    <div
                                      className={`h-full w-full origin-left transition-transform duration-150 ${barColor}`}
                                      style={{
                                        transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                                      }}
                                    />
                                  </div>
                                  <div className="tnum mt-1.5 flex items-center justify-between gap-3 text-xs text-light-muted">
                                    <span>
                                      <strong className="font-semibold text-light">
                                        {used.toLocaleString("en-IN")}
                                      </strong>{" "}
                                      / {effectiveLimit.toLocaleString("en-IN")} used
                                    </span>
                                    <span>{leftover.toLocaleString("en-IN")} left</span>
                                  </div>
                                </>
                              ) : (
                                <div className="text-xs font-medium text-danger">
                                  Outbound paused (limit 0)
                                </div>
                              )}
                              {inst.current_period_end && (
                                <div className="tnum mt-1 text-xs text-light-muted">
                                  Renews {formatDate(inst.current_period_end)}
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-4 align-middle">
                              <button
                                type="button"
                                onClick={() => openProviderModal(inst)}
                                title="Configure Gupshup / Meta WhatsApp Gateway"
                                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold ${
                                  hasWhatsApp
                                    ? "border-accent/20 bg-accent-soft text-light hover:border-accent/40"
                                    : "border-light/15 bg-surface-2 text-light-muted hover:border-light/30 hover:text-light"
                                }`}
                              >
                                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{activeProviderLabel}</span>
                              </button>
                              <div className="tnum mt-1 max-w-[140px] truncate text-xs text-light-muted">
                                {senderMode === "shared"
                                  ? "shared number"
                                  : inst.gupshup_app_name || inst.phone_number_id || "not set"}
                              </div>
                            </td>

                            <td className="px-3 py-4 text-center align-middle">
                              <div className="inline-flex flex-col items-center gap-1.5">
                                <span
                                  className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                    inst.is_active
                                      ? "border-accent/25 bg-accent-soft text-accent"
                                      : "border-danger/25 bg-danger-soft text-danger"
                                  }`}
                                >
                                  {inst.is_active ? "Active" : "Suspended"}
                                </span>
                                {inst.isDormant && inst.is_active && (
                                  <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-2 text-light-muted border border-light-muted/20">
                                    Dormant
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-4 text-right align-middle">
                              <OriginMenu
                                label={`Actions for ${inst.name}`}
                                align="end"
                                items={[
                                  {
                                    label: "Plan and quota",
                                    icon: Sliders,
                                    onSelect: () => openQuotaModal(inst),
                                  },
                                  {
                                    label: "Contact details",
                                    icon: Phone,
                                    onSelect: () => openContactModal(inst),
                                  },
                                  {
                                    label: "Record payment",
                                    icon: IndianRupee,
                                    onSelect: () => openPaymentModal(inst),
                                  },
                                  {
                                    label:
                                      quickRenewingId === inst.id
                                        ? "Renewing..."
                                        : "Quick renew 1 yr",
                                    icon: RefreshCw,
                                    onSelect: () => handleQuickRenew(inst),
                                  },
                                  {
                                    label: "WhatsApp reminder",
                                    icon: MessageCircle,
                                    onSelect: () => openRenewalWhatsApp(inst),
                                  },
                                  {
                                    label: inst.is_active ? "Suspend institute" : "Reactivate institute",
                                    icon: AlertTriangle,
                                    danger: inst.is_active,
                                    separatorBefore: true,
                                    onSelect: () => setSuspendModalInst(inst),
                                  },
                                  {
                                    label: "Permanently purge",
                                    icon: X,
                                    danger: true,
                                    onSelect: () => {
                                      setPurgeModalInst(inst);
                                      setPurgeConfirmSlug("");
                                    },
                                  },
                                ]}
                                trigger={
                                  <button
                                    type="button"
                                    aria-label={`Actions for ${inst.name}`}
                                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 bg-surface-1 px-3 text-[13px] font-semibold text-light hover:bg-surface-2"
                                  >
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                    <span>Actions</span>
                                  </button>
                                }
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Narrow Viewport Stacked Card Fallback (390px) */}
            <div className="md:hidden space-y-2.5">
              {filteredInstitutes.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-light-muted">
                  {institutes.length === 0
                    ? 'No institutes registered yet. Tap "Onboard Institute" to provision one.'
                    : "No institutes match the current search or filter."}
                </div>
              ) : (
                filteredInstitutes.map((inst) => {
                  const hasGupshup = Boolean(
                    inst.gupshup_api_key && inst.gupshup_app_name && (inst.gupshup_source_number || inst.phone_number_id)
                  );
                  const hasMeta = Boolean(inst.whatsapp_token && inst.phone_number_id);
                  const senderMode = inferSenderMode(inst);
                  const hasWhatsApp = senderMode === "shared" || hasGupshup || hasMeta;
                  const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
                  const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
                  const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);
                  const effectiveLimit =
                    inst.effectiveLimit ?? resolveEffectiveLimit(inst);
                  const used = getEffectiveUsedForCurrentMonth(inst);
                  const leftover = inst.remaining ?? Math.max(0, effectiveLimit - used);
                  const usagePct =
                    effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 100;
                  const barColor =
                    usagePct >= 100
                      ? "bg-danger"
                      : usagePct >= 80
                      ? "bg-light-muted"
                      : "bg-accent";

                  return (
                    <div
                      key={inst.id}
                      className={`bg-surface-1 border border-light/10 border-l-[3px] rounded-[10px] p-4 space-y-3 ${
                        inst.is_active ? "border-l-accent" : "border-l-danger"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-light text-sm truncate">{inst.name}</div>
                          <div className="text-[11px] tnum text-light-muted mt-0.5">
                            {inst.slug} · {batchCount}b · {studentCount}s
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                              inst.is_active
                                ? "bg-accent-soft text-light border-accent/20"
                                : "bg-danger-soft text-danger border-danger/20"
                            }`}
                          >
                            {inst.is_active ? "Active" : "Suspended"}
                          </span>
                          {inst.isDormant && inst.is_active && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-2 text-light-muted border border-light-muted/20">
                              Dormant
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs bg-deep border border-light/10 rounded-md px-2.5 py-2">
                        <span className="tnum text-light truncate">
                          {adminProfile?.email || "Unassigned"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyLoginLink(inst)}
                          className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-light shrink-0 inline-flex items-center justify-center gap-1"
                        >
                          {copiedId === inst.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Link</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="capitalize font-medium text-light">
                            {inst.plan_tier || "starter"} tier
                          </span>
                          <span className="tnum text-[11px] text-light-muted tnum">
                            {used.toLocaleString("en-IN")} /{" "}
                            {effectiveLimit === 0 ? "0 (Paused)" : effectiveLimit.toLocaleString("en-IN")}
                          </span>
                        </div>
                        {effectiveLimit > 0 && (
                          <div className="w-full bg-surface-2 rounded-full h-1.5 overflow-hidden border border-light/10">
                            <div
                              className={`h-full w-full origin-left ${barColor}`}
                              style={{
                                transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                              }}
                            />
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[11px] text-light-muted mt-1 tnum">
                          <span>
                            Leftover: <strong className="text-light">{leftover.toLocaleString("en-IN")}</strong>
                            {inst.current_period_end
                              ? ` · Renews ${formatDate(inst.current_period_end)}`
                              : ""}
                          </span>
                          <span>
                            {inst.billing_status === "stopped"
                              ? "Stopped"
                              : inst.billing_status === "paused"
                              ? "Paused"
                              : inst.billing_status === "trial"
                              ? inst.trial_ends_at
                                ? `Trial ends ${formatDate(inst.trial_ends_at)}`
                                : "Trial"
                              : inst.auto_renew === false
                              ? "Manual"
                              : "Auto-Renew"}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openQuotaModal(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1"
                        >
                          <Sliders className="w-3 h-3" />
                          <span>Plan &amp; Cycle</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openContactModal(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Contact</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openPaymentModal(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-accent-soft text-light border border-accent/20 inline-flex items-center justify-center gap-1"
                        >
                          <IndianRupee className="w-3 h-3" />
                          <span>Pay</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickRenew(inst)}
                          disabled={quickRenewingId === inst.id}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-accent/15 text-accent border border-accent/30 inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{quickRenewingId === inst.id ? "..." : "Renew 1y"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openRenewalWhatsApp(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-surface-2 text-light border border-light/15 inline-flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WA Remind</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openProviderModal(inst)}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                            hasWhatsApp
                              ? "bg-accent-soft text-light border-accent/20"
                              : "bg-surface-2 text-light-muted border-light-muted/20"
                          }`}
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>
                            {senderMode === "shared"
                              ? BRAND_FACTS.name
                              : hasGupshup
                              ? "Gupshup"
                              : hasMeta
                              ? "Meta"
                              : "Creds"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateInviteLink(inst, false)}
                          disabled={generatingInviteId === inst.id}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-deep border border-light/20 text-light inline-flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Setup Link</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSuspendModalInst(inst)}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border ${
                            inst.is_active
                              ? "bg-danger-soft/70 text-danger border-danger/20"
                              : "bg-accent-soft text-light border-accent/20"
                          }`}
                        >
                          {inst.is_active ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 1B: MESSAGING & COST TELEMETRY DASHBOARD                  */}
        {/* ============================================================ */}
        {activeTab === "messaging" && (
          <section
            id="admin-tabpanel-messaging"
            role="tabpanel"
            aria-labelledby="admin-tab-messaging"
          >
            <MessagingMetricsTab />
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 2: PAYMENTS & SUBSCRIPTION BILLING LEDGER                 */}
        {/* ============================================================ */}
        {activeTab === "payments" && (
          <section
            id="admin-tabpanel-payments"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Payments"
              title="Subscription payments"
              sentence="Record UPI, bank transfer, cash, or cheque payments and renew yearly billing cycles."
              actions={
                <>
                  <select
                    aria-label="Filter payments by institute"
                    value={paymentInstituteFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentInstituteFilter(val);
                      fetchPayments(val);
                    }}
                    className="field sm:w-52"
                  >
                    <option value="">All Institutes</option>
                    {institutes.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => openPaymentModal(null)}
                    className="btn-primary shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Record payment</span>
                  </button>
                </>
              }
            />

            <LedgerStrip
              items={[
                {
                  label: "Collected this month",
                  value: formatCurrency(paymentSummary.monthCollectedPaise),
                },
                {
                  label: "Total collected",
                  value: formatCurrency(paymentSummary.totalCollectedPaise),
                  hint: "Ledger total",
                },
                {
                  label: "Pending entries",
                  value: (paymentSummary.pendingCount || 0).toLocaleString("en-IN"),
                  tone: (paymentSummary.pendingCount || 0) > 0 ? "danger" : "muted",
                },
              ]}
            />

            {/* Mobile stacked payment cards */}
            <div className="space-y-2.5 md:hidden">
              {loadingPayments && payments.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-light-muted">
                  Loading payment ledger...
                </div>
              ) : payments.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-light-muted">
                  No payment records yet. Tap &quot;Record payment&quot; to log one.
                </div>
              ) : (
                payments.map((pay) => (
                  <div
                    key={pay.id}
                    className={`rounded-[10px] border border-light/10 border-l-[3px] bg-surface-1 p-4 space-y-2.5 ${
                      pay.status === "paid"
                        ? "border-l-accent"
                        : pay.status === "pending"
                        ? "border-l-light-muted"
                        : "border-l-danger"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-light">
                          {pay.institute?.name || instituteNameById[pay.institute_id] || "-"}
                        </div>
                        <div className="tnum mt-0.5 text-[11px] text-light-muted">
                          {formatDate(pay.created_at)} · <span className="capitalize">{pay.plan_tier}</span>
                        </div>
                      </div>
                      <span className="tnum shrink-0 text-base font-extrabold text-light">
                        {formatCurrency(pay.amount_paise, pay.currency || "INR")}
                      </span>
                    </div>
                    <div className="tnum text-[11px] text-light-muted">
                      {pay.billing_period_start
                        ? `${formatDate(pay.billing_period_start)} → ${formatDate(pay.billing_period_end)}`
                        : `${formatDate(pay.valid_from)} → ${formatDate(pay.valid_until)}`}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light/10 pt-2.5">
                      <div className="tnum text-[11px] text-light-muted">
                        <span className="uppercase text-light">{pay.payment_method || "upi"}</span>
                        {pay.reference_no ? ` · ${pay.reference_no}` : ""}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            pay.status === "paid"
                              ? "border-accent/20 bg-accent-soft text-light"
                              : pay.status === "pending"
                              ? "border-light-muted/20 bg-surface-2 text-light-muted"
                              : "border-danger/20 bg-danger-soft text-danger"
                          }`}
                        >
                          {pay.status}
                        </span>
                        {pay.status === "pending" && (
                          <button
                            type="button"
                            disabled={markingPaymentId === pay.id}
                            onClick={() => handleUpdatePaymentStatus(pay, "paid")}
                            className="min-h-[36px] rounded border border-accent/30 bg-accent-soft px-3 text-[11px] font-semibold text-light hover:bg-accent hover:text-deep disabled:opacity-50"
                          >
                            {markingPaymentId === pay.id ? "Updating..." : "Mark Paid"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden panel overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Institute</th>
                      <th className="py-2.5 px-4">Plan &amp; Cycle</th>
                      <th className="py-2.5 px-4">Method &amp; Ref</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light/10 text-[13px]">
                    {loadingPayments && payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-light-muted">
                          Loading payment ledger...
                        </td>
                      </tr>
                    ) : payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-light-muted">
                          No payment records yet. Click &quot;Record Payment&quot; to log one.
                        </td>
                      </tr>
                    ) : (
                      payments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-surface-2/80">
                          <td className="py-2.5 px-4 tnum text-[11px] text-light-muted tnum whitespace-nowrap">
                            {formatDate(pay.created_at)}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-light">
                              {pay.institute?.name || instituteNameById[pay.institute_id] || "-"}
                            </div>
                            {pay.notes && (
                              <div className="text-[11px] text-light-muted truncate max-w-[220px]">
                                {pay.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="capitalize font-medium text-light">{pay.plan_tier}</div>
                            <div className="text-[11px] text-light-muted tnum">
                              {pay.billing_period_start
                                ? `${formatDate(pay.billing_period_start)} → ${formatDate(pay.billing_period_end)}`
                                : `${formatDate(pay.valid_from)} → ${formatDate(pay.valid_until)}`}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="uppercase tnum text-[11px] text-light">
                              {pay.payment_method || "upi"}
                            </div>
                            <div className="tnum text-[11px] text-light-subtle truncate max-w-[160px]">
                              {pay.reference_no || "-"}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right tnum font-semibold text-light tnum">
                            {formatCurrency(pay.amount_paise, pay.currency || "INR")}
                          </td>
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                                  pay.status === "paid"
                                    ? "bg-accent-soft text-light border-accent/20"
                                    : pay.status === "pending"
                                    ? "bg-surface-2 text-light-muted border-light-muted/20"
                                    : "bg-danger-soft text-danger border-danger/20"
                                }`}
                              >
                                {pay.status}
                              </span>
                              {pay.status === "pending" && (
                                <button
                                  type="button"
                                  disabled={markingPaymentId === pay.id}
                                  onClick={() => handleUpdatePaymentStatus(pay, "paid")}
                                  className="min-h-[36px] px-3 text-[11px] font-medium rounded border border-accent/30 bg-accent-soft text-light hover:bg-accent hover:text-deep disabled:opacity-50"
                                >
                                  {markingPaymentId === pay.id ? "Updating..." : "Mark Paid"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 3: GUPSHUP DELIVERY, FAILURE & QUOTA ALERTS              */}
        {/* ============================================================ */}
        {activeTab === "alerts" && (
          <section
            id="admin-tabpanel-alerts"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Alerts"
              title="Delivery and quota alerts"
              sentence="API failures, rejected deliveries, 80%/100% usage warnings, and client allowance requests."
              actions={
                <>
                  <button
                    type="button"
                    onClick={fetchAlerts}
                    disabled={loadingAlerts}
                    className="btn-secondary"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingAlerts ? "animate-spin" : ""}`} aria-hidden="true" />
                    <span>Reload</span>
                  </button>
                  {alerts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleResolveAlert(null, true)}
                      className="btn-primary"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Resolve all</span>
                    </button>
                  )}
                </>
              }
            />

            {alerts.length === 0 ? (
              <div className="panel p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-light mx-auto" />
                <div className="text-sm font-medium text-light">No Open Delivery or Quota Alerts</div>
                <p className="text-xs text-light-muted">
                  All Gupshup dispatches and institute allowances are running smoothly.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`panel p-4 border-l-[3px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      al.severity === "critical"
                        ? "border-l-danger bg-danger-soft/20"
                        : al.severity === "info"
                        ? "border-l-accent bg-accent-soft/20"
                        : "border-l-light-muted bg-surface-2/20"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] tnum uppercase font-semibold border ${
                            al.severity === "critical"
                              ? "bg-danger-soft text-danger border-danger/25"
                              : al.severity === "info"
                              ? "bg-accent-soft text-light border-accent/25"
                              : "bg-surface-2 text-light-muted border-light-muted/25"
                          }`}
                        >
                          {al.alert_type}
                        </span>
                        <span className="font-medium text-xs text-light">
                          {al.institute?.name || instituteNameById[al.institute_id] || "Platform"}
                        </span>
                        <span className="text-[11px] tnum text-light-subtle tnum">
                          {formatTimestamp(al.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-light leading-relaxed">{al.message}</p>
                      {(al.recipient_phone || al.template_name || al.error_code) && (
                        <div className="text-[11px] tnum text-light-muted flex flex-wrap gap-3">
                          {al.template_name && <span>Template: {al.template_name}</span>}
                          {al.recipient_phone && <span>Phone: {al.recipient_phone}</span>}
                          {al.error_code && <span>Code: {al.error_code}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {(al.alert_type === "low_quota" ||
                        al.alert_type === "quota_exhausted" ||
                        al.alert_type === "quota_request") &&
                        al.institute_id && (
                          <button
                            type="button"
                            onClick={() => {
                              const found = institutes.find((i) => i.id === al.institute_id);
                              if (found) openQuotaModal(found);
                            }}
                            className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 border border-light/20 rounded-md text-xs font-medium text-light"
                          >
                            Adjust Limit
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(al.id, false)}
                        className="px-3 min-h-[44px] bg-deep hover:bg-surface-2 border border-light/20 rounded-md text-xs font-medium text-light"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 4: PLATFORM ANALYTICS                                    */}
        {/* ============================================================ */}
        {activeTab === "analytics" && (
          <section
            id="admin-tabpanel-analytics"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Analytics"
              title="Analytics"
              sentence="Subscription distribution, zero-dispatch watchlist, and estimated unit economics."
              actions={
                <button
                  type="button"
                  onClick={fetchAnalytics}
                  disabled={loadingAnalytics}
                  className="btn-secondary"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingAnalytics ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>Reload</span>
                </button>
              }
            />

            {loadingAnalytics && !analytics ? (
              <div className="panel p-8 text-center text-xs text-light-muted">
                Loading analytics ledger...
              </div>
            ) : analytics ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Plan Tier Distribution */}
                <div className="panel p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-light/10 pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-light">Active Plan Distribution</h3>
                      <p className="text-xs text-light-muted">
                        Yearly run-rate: <span className="tnum font-semibold text-light tnum">₹{(analytics.mrrINR || 0).toLocaleString("en-IN")}</span>
                      </p>
                    </div>
                    <span className="text-xs tnum text-light-muted tnum">
                      {analytics.activeInstitutes || 0} active
                    </span>
                  </div>

                  <div className="space-y-3">
                    {Object.entries(analytics.planCounts || {}).map(([tier, count]) => {
                      const totalActive = Math.max(1, analytics.activeInstitutes || 1);
                      const pct = Math.round((count / totalActive) * 100);
                      const tierPrice = getPlanDetails(tier).price_inr || 0;
                      return (
                        <div key={tier} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="capitalize font-medium text-light">
                              {tier}
                              {tierPrice > 0 && (
                                <span className="text-light-muted font-normal ml-1.5 tnum">
                                  (₹{tierPrice.toLocaleString("en-IN")}/yr)
                                </span>
                              )}
                            </span>
                            <span className="tnum text-light-muted tnum">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full bg-surface-2 border border-light/10 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full w-full origin-left bg-accent transition-transform duration-150"
                              style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Zero-Message / Dormant Watchlist */}
                <div className="panel p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-light/10 pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-light">Zero-Dispatch Watchlist</h3>
                      <p className="text-xs text-light-muted">
                        Active institutes with 0 WhatsApp credits used this cycle
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-surface-2 text-light-muted border border-light-muted/20 text-xs tnum tnum">
                      {analytics.dormantCount || 0} flagged
                    </span>
                  </div>

                  {!analytics.dormantInstitutes || analytics.dormantInstitutes.length === 0 ? (
                    <div className="py-6 text-center text-xs text-light font-medium">
                      Every active institute has used credits this cycle.
                    </div>
                  ) : (
                    <div className="divide-y divide-light/10">
                      {analytics.dormantInstitutes.map((inst) => (
                        <div
                          key={inst.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-light truncate">{inst.name}</div>
                            <div className="tnum text-[11px] text-light-muted">
                              {inst.slug} · {inst.tier || "starter"}
                            </div>
                          </div>
                          <span className="text-[11px] text-light-subtle tnum tnum shrink-0">
                            Joined {formatDate(inst.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Per-Institute Revenue vs Gupshup Cost & Net Margin */}
                <div className="panel p-5 space-y-4 lg:col-span-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light/10 pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-light">
                        Institute Economics: Revenue vs. Est. Gupshup Cost
                      </h3>
                      <p className="text-xs text-light-muted">
                        Monthly collected subscription revenue minus estimated WhatsApp template spend
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs tnum tnum">
                      <span>
                        Rev:{" "}
                        <strong className="text-light">
                          {formatCurrency(analytics.totalRevenueThisMonthPaise || 0)}
                        </strong>
                      </span>
                      <span>
                        Est. Cost:{" "}
                        <strong className="text-danger">
                          {formatCurrency(analytics.totalCostPaise || 0)}
                        </strong>
                      </span>
                      <span>
                        Net Margin:{" "}
                        <strong className="text-light">
                          {formatCurrency(analytics.netMarginPaise || 0)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Mobile Economics Cards */}
                  <div className="space-y-2.5 md:hidden">
                    {(analytics.perInstituteEconomics || []).map((row) => (
                      <div
                        key={row.id}
                        className="rounded-[10px] border border-light/10 bg-deep p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-light">{row.name}</div>
                            <div className="capitalize text-[11px] text-light-muted">
                              {row.plan_tier} · {row.provider}
                            </div>
                          </div>
                          <span
                            className={`tnum shrink-0 font-bold ${
                              row.netMarginPaise >= 0 ? "text-light" : "text-danger"
                            }`}
                          >
                            {formatCurrency(row.netMarginPaise)}
                          </span>
                        </div>
                        <div className="tnum text-[11px] text-light-muted">
                          {row.used.toLocaleString("en-IN")} / {row.limit.toLocaleString("en-IN")} used ({row.remaining.toLocaleString("en-IN")} left)
                        </div>
                        <div className="flex items-center justify-between border-t border-light/10 pt-2 text-[11px] tnum">
                          <span className="text-light-muted">
                            Rev: <strong className="text-light">{formatCurrency(row.revenueThisMonthPaise)}</strong>
                          </span>
                          <span className="text-light-muted">
                            Cost: <strong className="text-danger">{formatCurrency(row.estimatedCostPaise)}</strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                        <tr>
                          <th className="py-2 px-3">Institute</th>
                          <th className="py-2 px-3">Plan &amp; Gateway</th>
                          <th className="py-2 px-3 text-right">Used / Limit (Leftover)</th>
                          <th className="py-2 px-3 text-right">Revenue (Mo)</th>
                          <th className="py-2 px-3 text-right">Est. Cost</th>
                          <th className="py-2 px-3 text-right">Net Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light/10 text-[13px]">
                        {(analytics.perInstituteEconomics || []).map((row) => (
                          <tr key={row.id} className="hover:bg-surface-2/70">
                            <td className="py-2 px-3 font-medium text-light">{row.name}</td>
                            <td className="py-2 px-3 capitalize text-light-muted">
                              {row.plan_tier} · {row.provider}
                            </td>
                            <td className="py-2 px-3 text-right tnum tnum text-light-muted">
                              {row.used.toLocaleString("en-IN")} / {row.limit.toLocaleString("en-IN")}{" "}
                              <span className="text-light">({row.remaining.toLocaleString("en-IN")} left)</span>
                            </td>
                            <td className="py-2 px-3 text-right tnum tnum text-light">
                              {formatCurrency(row.revenueThisMonthPaise)}
                            </td>
                            <td className="py-2 px-3 text-right tnum tnum text-danger">
                              {formatCurrency(row.estimatedCostPaise)}
                            </td>
                            <td
                              className={`py-2 px-3 text-right tnum font-semibold tnum ${
                                row.netMarginPaise >= 0 ? "text-light" : "text-danger"
                              }`}
                            >
                              {formatCurrency(row.netMarginPaise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recent Audit Events Snapshot */}
                <div className="panel p-5 space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between border-b border-light/10 pb-3">
                    <h3 className="text-sm font-medium text-light">Recent Platform Events</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("audit")}
                      className="min-h-[44px] px-2 text-xs font-medium text-light hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Full Audit Log</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!analytics.recentAuditEvents || analytics.recentAuditEvents.length === 0 ? (
                    <div className="py-4 text-xs text-light-muted">
                      No recent audit events logged yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-light/10">
                      {analytics.recentAuditEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="tnum text-[11px] px-1.5 py-0.5 rounded-md bg-surface-2 border border-light/10 text-light shrink-0">
                              {ev.action}
                            </span>
                            <span className="text-light truncate">
                              {ev.entity_name || ev.entity_type || "System event"}
                            </span>
                            <span className="text-light-muted tnum text-[11px] truncate">
                              by {ev.actor_email}
                            </span>
                          </div>
                          <span className="text-[11px] tnum text-light-subtle tnum shrink-0">
                            {formatTimestamp(ev.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="panel p-6 text-xs text-light-muted">
                Analytics data unavailable.
              </div>
            )}
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 3: DEMO REQUESTS QUEUE                                   */}
        {/* ============================================================ */}
        {activeTab === "operator" && (
          <section
            id="admin-tabpanel-operator"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Operator bot"
              title="Operator WhatsApp bot"
              sentence={`Verified numbers get a menu-driven status and metrics bot on the shared ${BRAND_FACTS.name} number.`}
              actions={
                <button
                  type="button"
                  onClick={fetchOperatorNumbers}
                  disabled={loadingOperator}
                  className="btn-secondary"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingOperator ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>Reload</span>
                </button>
              }
            />

            {operatorWarning && (
              <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{operatorWarning}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="panel p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="font-medium text-sm text-light">Verified numbers</h3>
                  <p className="text-xs text-light-muted">
                    Only these numbers can reach the admin bot. Other numbers keep the parent help reply.
                  </p>
                </div>
                <form onSubmit={handleAddOperatorNumber} className="space-y-3">
                  <div>
                    <label htmlFor="operator-phone" className="block text-xs font-medium text-light mb-1">
                      Phone number
                    </label>
                    <input
                      id="operator-phone"
                      type="tel"
                      inputMode="tel"
                      placeholder="9876543210 or +91 98765 43210"
                      value={operatorForm.phone}
                      onChange={(e) => setOperatorForm({ ...operatorForm, phone: e.target.value })}
                      className="field w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="operator-label" className="block text-xs font-medium text-light mb-1">
                      Name (optional)
                    </label>
                    <input
                      id="operator-label"
                      type="text"
                      placeholder="Founder, support, etc."
                      value={operatorForm.label}
                      onChange={(e) => setOperatorForm({ ...operatorForm, label: e.target.value })}
                      className="field w-full"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingOperator}
                    className="w-full min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                  >
                    {savingOperator ? "Adding..." : "Add number"}
                  </button>
                </form>
              </div>

              <div className="panel p-4 sm:p-5 space-y-2">
                <h3 className="font-medium text-sm text-light">Bot menu</h3>
                <p className="text-xs text-light-muted">
                  Text the shared number from a verified phone. Reply with a number or keyword.
                </p>
                <ul className="text-xs text-light space-y-1.5">
                  <li><span className="tnum font-semibold">1 STATUS</span>: API status, webhook secrets, cron heartbeats, open alerts</li>
                  <li><span className="tnum font-semibold">2 METRICS</span>: client totals, students, credits used this year</li>
                  <li><span className="tnum font-semibold">3 CLIENTS</span>: every client with plan and quota usage</li>
                  <li><span className="tnum font-semibold">4 QUOTA</span>: clients near or over limit, paused or suspended</li>
                  <li><span className="tnum font-semibold">5 MESSAGES</span>: monthly sends, jobs, today count, estimated cost</li>
                  <li><span className="tnum font-semibold">6 HELP</span>: show the menu again</li>
                </ul>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="px-4 py-3 border-b border-light/10 bg-surface-2/60 flex items-center justify-between">
                <span className="text-xs font-semibold text-light">Verified list</span>
                <span className="text-xs tnum text-light-muted tnum">{operatorNumbers.length} numbers</span>
              </div>
              {loadingOperator && operatorNumbers.length === 0 ? (
                <div className="p-8 text-center text-xs text-light-muted">Loading verified numbers...</div>
              ) : operatorNumbers.length === 0 ? (
                <div className="p-8 text-center text-xs text-light-muted">
                  No verified numbers yet. Add one above to enable the admin bot on WhatsApp.
                </div>
              ) : (
                <div className="divide-y divide-light/10">
                  {operatorNumbers.map((entry) => (
                    <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-2/60">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="tnum text-sm text-light tnum">+91 {entry.phone}</span>
                          {entry.label && (
                            <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 text-[11px] font-medium text-light">
                              {entry.label}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-light-muted mt-1">
                          Added {formatTimestamp(entry.created_at)}
                        </div>
                      </div>
                      <HoldToConfirm
                        onConfirm={() => handleRemoveOperatorNumber(entry)}
                        disabled={removingOperatorId === entry.id}
                        className="shrink-0 px-3 text-xs"
                      >
                        {removingOperatorId === entry.id ? "Removing..." : "Hold to remove"}
                      </HoldToConfirm>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === "demos" && (
          <section
            id="admin-tabpanel-demos"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Institute enquiries"
              title="Enquiry queue"
              sentence="Inbound institute enquiries sent to your Telegram and email. Onboard any verified centre in one click."
              actions={
                <>
                  <button
                    type="button"
                    onClick={fetchDemoRequests}
                    disabled={loadingDemos}
                    className="btn-secondary"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingDemos ? "animate-spin" : ""}`} aria-hidden="true" />
                    <span>Reload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoForm(EMPTY_DEMO_FORM);
                      setShowLogDemoModal(true);
                    }}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Log enquiry</span>
                  </button>
                </>
              }
            />

            {demoWarning && (
              <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Enquiry queue notice: {demoWarning}</span>
              </div>
            )}

            <div className="panel overflow-hidden">
              {loadingDemos && demoRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-light-muted">Loading enquiries...</div>
              ) : demoRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-light-muted">
                  No institute enquiries yet. Use &quot;Log enquiry&quot; or wait for inbound submissions from the enquiry form.
                </div>
              ) : (
                <div className="divide-y divide-light/10">
                  {demoRequests.map((lead) => {
                    const meta = DEMO_STATUS_META[lead.status] || DEMO_STATUS_META.new;
                    return (
                      <div
                        key={lead.id}
                        className={`p-4 border-l-[3px] ${meta.accent} flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-2/60`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm text-light">
                              {lead.institute_name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            {lead.student_count_estimate && (
                              <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 text-[11px] tnum text-light-muted tnum">
                                {lead.student_count_estimate} students
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-light-muted">
                            <span className="font-medium text-light">{lead.contact_name}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(lead.contact_phone, "phone")}
                              className="min-h-[44px] inline-flex items-center gap-1 tnum hover:text-light"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{lead.contact_phone}</span>
                            </button>
                            {lead.contact_email && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(lead.contact_email, "email")}
                                className="min-h-[44px] inline-flex items-center gap-1 tnum hover:text-light"
                              >
                                <Mail className="w-3 h-3" />
                                <span>{lead.contact_email}</span>
                              </button>
                            )}
                            <span className="tnum text-[11px] text-light-subtle tnum">
                              {formatTimestamp(lead.created_at)}
                            </span>
                          </div>

                          {lead.notes && (
                            <p className="text-xs text-light-muted bg-deep border border-light/10 rounded px-2.5 py-1.5 mt-1">
                              {lead.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Status for ${lead.institute_name}`}
                            value={lead.status || "new"}
                            onChange={(e) => handleUpdateDemoStatus(lead, e.target.value)}
                            className="field sm:w-auto"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="converted">Converted</option>
                            <option value="archived">Archived</option>
                          </select>

                          {lead.status === "converted" ? (
                            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-3 text-xs font-semibold text-accent">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Onboarded</span>
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={onboardingLeadId === lead.id}
                                onClick={() => handleOneClickOnboard(lead)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-bold text-deep hover:bg-accent-hover disabled:opacity-60"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {onboardingLeadId === lead.id ? "Onboarding..." : "1-Click Onboard"}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConvertDemoToOnboard(lead)}
                                className="px-3 min-h-[44px] bg-surface-2 hover:bg-light/10 text-light border border-light/15 rounded-md text-xs font-medium"
                              >
                                Customize
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 4: AUDIT LOG VIEWER                                      */}
        {/* ============================================================ */}
        {activeTab === "audit" && (
          <section
            id="admin-tabpanel-audit"
            className="space-y-4"
          >
            <PageHeader
              eyebrow="Audit log"
              title="Audit trail"
              sentence="Recent administrative actions across tenants and platform settings."
              actions={
                <>
                  <select
                    aria-label="Filter audit logs by institute"
                    value={auditInstituteFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAuditInstituteFilter(val);
                      fetchAuditLogs(val);
                    }}
                    className="field sm:w-52"
                  >
                    <option value="">All Institutes</option>
                    {institutes.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => fetchAuditLogs(auditInstituteFilter)}
                    disabled={loadingAudit}
                    className="btn-secondary shrink-0"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingAudit ? "animate-spin" : ""}`} aria-hidden="true" />
                    <span>Reload</span>
                  </button>
                </>
              }
            />

            {auditWarning && (
              <div className="p-3 bg-surface-2 border border-light-muted/25 rounded-lg text-xs text-light-muted flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Audit log notice: {auditWarning}</span>
              </div>
            )}

            {/* Mobile Audit Log Cards */}
            <div className="space-y-2.5 md:hidden">
              {loadingAudit && auditLogs.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-light-muted">
                  Loading audit records...
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-light-muted">
                  No audit log entries found for this filter.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-[10px] border border-light/10 bg-surface-1 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block rounded-md border border-light/10 bg-surface-2 px-2 py-0.5 tnum text-[11px] text-light">
                        {log.action}
                      </span>
                      <span className="tnum shrink-0 text-[11px] text-light-muted">
                        {formatTimestamp(log.created_at)}
                      </span>
                    </div>
                    <div>
                      <div className="font-semibold text-light">
                        {log.entity_name || log.entity_type || "-"}
                      </div>
                      {log.entity_id ? (
                        <div className="tnum truncate text-[11px] text-light-subtle">
                          {log.entity_id}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light/10 pt-2 text-[11px] text-light-muted">
                      <span className="tnum truncate">{log.actor_email || "-"}</span>
                      <span className="shrink-0">
                        {log.institute_id
                          ? instituteNameById[log.institute_id] || log.institute_id
                          : "Platform"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden panel overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="border-b border-light/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                    <tr>
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Entity</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Institute</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light/10 text-[13px]">
                    {loadingAudit && auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-light-muted">
                          Loading audit records...
                        </td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-light-muted">
                          No audit log entries found for this filter.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-surface-2/80 min-h-[44px]">
                          <td className="py-2.5 px-4 tnum text-[11px] text-light-muted tnum whitespace-nowrap">
                            {formatTimestamp(log.created_at)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-surface-2 border border-light/10 tnum text-[11px] text-light">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-light">
                              {log.entity_name || log.entity_type || "-"}
                            </div>
                            {log.entity_id && (
                              <div className="tnum text-[11px] text-light-subtle">
                                {log.entity_id}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 tnum text-[11px] text-light-muted">
                            {log.actor_email || "-"}
                          </td>
                          <td className="py-2.5 px-4 text-light-muted">
                            {log.institute_id
                              ? instituteNameById[log.institute_id] || (
                                  <span className="tnum text-[11px]">{log.institute_id}</span>
                                )
                              : "Platform"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
    </PortalShell>

      {/* --- MODAL: EDIT PLAN, LIMIT & CUSTOM MONTHLY BILLING CYCLE --- */}
      {showQuotaModal && selectedInstForQuota && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quota-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-lg p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="quota-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  Plan, Credit Limit &amp; Yearly Cycle
                </h3>
                <p className="text-xs text-light-muted mt-0.5">{selectedInstForQuota.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowQuotaModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => handleSaveQuota(e, null)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Plan Tier</label>
                  <select
                    value={quotaForm.plan_tier}
                    onChange={(e) => setQuotaForm({ ...quotaForm, plan_tier: e.target.value })}
                    className="field"
                  >
                    <option value="starter">Starter (12,000 credits/year)</option>
                    <option value="growth">Growth (36,000 credits/year)</option>
                    <option value="pro">Pro (100,000 credits/year)</option>
                    <option value="enterprise">Enterprise legacy (100,000 credits/year)</option>
                    <option value="custom">Custom Deal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Custom Credit Limit (Any Plan)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Blank = plan default"
                    value={quotaForm.msg_limit_override}
                    onChange={(e) =>
                      setQuotaForm({ ...quotaForm, msg_limit_override: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
              </div>
              <p className="text-[11px] text-light-muted -mt-2">
                Overrides plan limit regardless of tier (e.g. set 1,200 on Starter or 0 to pause).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-light/10">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Used Messages This Cycle
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={quotaForm.messages_sent_this_month}
                      onChange={(e) =>
                        setQuotaForm({ ...quotaForm, messages_sent_this_month: e.target.value })
                      }
                      className="field tnum"
                    />
                    <button
                      type="button"
                      onClick={() => setQuotaForm({ ...quotaForm, messages_sent_this_month: "0" })}
                      className="px-3 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20 shrink-0"
                      title="Reset counter to 0"
                    >
                      Zero
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Subscription Status
                  </label>
                  <select
                    value={quotaForm.billing_status}
                    onChange={(e) => setQuotaForm({ ...quotaForm, billing_status: e.target.value })}
                    className="field"
                  >
                    <option value="active">Active (Sending Allowed)</option>
                    <option value="trial">Trial</option>
                    <option value="paused">Paused (Blocked)</option>
                    <option value="stopped">Stopped (Manually Ended)</option>
                  </select>
                </div>
              </div>

              <div className="pt-1 border-t border-light/10">
                <label htmlFor="quota-trial-end" className="block text-xs font-medium text-light mb-1">
                  Trial ends on (optional)
                </label>
                <input
                  id="quota-trial-end"
                  type="date"
                  value={quotaForm.trial_ends_at}
                  onChange={(e) => setQuotaForm({ ...quotaForm, trial_ends_at: e.target.value })}
                  className="field tnum"
                />
                <p className="text-[11px] text-light-muted mt-1">
                  Trials are manual. Leave blank for no trial; after this date roster writes and
                  WhatsApp alerts pause until the plan is upgraded.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Cycle Start Date
                  </label>
                  <input
                    type="date"
                    value={quotaForm.current_period_start}
                    onChange={(e) =>
                      setQuotaForm({ ...quotaForm, current_period_start: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Next Yearly Renewal Date
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={quotaForm.current_period_end}
                      onChange={(e) =>
                        setQuotaForm({ ...quotaForm, current_period_end: e.target.value })
                      }
                      className="field tnum"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const base = quotaForm.current_period_end || quotaForm.current_period_start;
                        const next = advanceBillingYear(base);
                        if (next) setQuotaForm({ ...quotaForm, current_period_end: next });
                      }}
                      className="px-2.5 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-[11px] font-medium border border-light/20 shrink-0"
                      title="Extend renewal date by 1 year"
                    >
                      +1 Yr
                    </button>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-surface-2 border border-light/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quotaForm.auto_renew}
                  onChange={(e) => setQuotaForm({ ...quotaForm, auto_renew: e.target.checked })}
                  className="w-4 h-4 rounded border-light/20 accent-accent"
                />
                <span className="text-xs text-light">
                  <strong className="font-semibold">Continue year-wise automatically</strong> until I
                  manually stop this subscription
                </span>
              </label>

              {(() => {
                const previewLimit =
                  quotaForm.msg_limit_override !== "" && !isNaN(Number(quotaForm.msg_limit_override))
                    ? Math.max(0, parseInt(quotaForm.msg_limit_override, 10))
                    : getPlanDetails(quotaForm.plan_tier).credits ?? 12000;
                const previewUsed = Math.max(
                  0,
                  parseInt(quotaForm.messages_sent_this_month || "0", 10) || 0
                );
                const previewLeftover = Math.max(0, previewLimit - previewUsed);
                const previewPct =
                  previewLimit > 0 ? Math.min(100, Math.round((previewUsed / previewLimit) * 100)) : 100;

                return (
                  <div className="p-3 rounded-lg bg-accent-soft/50 border border-accent/20 text-xs flex flex-wrap items-center justify-between gap-2 tnum tnum">
                    <span>
                      New Limit: <strong className="text-light">{previewLimit.toLocaleString("en-IN")}</strong>
                    </span>
                    <span>
                      Used: <strong className="text-light">{previewUsed.toLocaleString("en-IN")}</strong> ({previewPct}%)
                    </span>
                    <span className="text-light font-semibold">
                      Leftover: {previewLeftover.toLocaleString("en-IN")} credits
                    </span>
                  </div>
                );
              })()}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-light/10">
                <button
                  type="button"
                  disabled={savingQuota}
                  onClick={() => handleSaveQuota(null, "renew_now")}
                  className="px-3 min-h-[44px] bg-accent-soft hover:bg-accent hover:text-deep text-light border border-accent/25 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Renew +1 Month &amp; Reset</span>
                </button>

                {quotaForm.billing_status === "stopped" ? (
                  <button
                    type="button"
                    disabled={savingQuota}
                    onClick={() => handleSaveQuota(null, "resume_subscription")}
                    className="px-3 min-h-[44px] bg-accent-soft text-light border border-accent/25 rounded-lg text-xs font-medium"
                  >
                    Resume Subscription
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingQuota}
                    onClick={() => handleSaveQuota(null, "stop_subscription")}
                    className="px-3 min-h-[44px] bg-danger-soft hover:bg-danger/20 text-danger border border-danger/25 rounded-lg text-xs font-medium"
                  >
                    Stop Subscription
                  </button>
                )}

                <div className="flex-1 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuotaModal(false)}
                    className="px-4 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingQuota}
                    className="px-5 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                  >
                    {savingQuota ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: INSTITUTE CONTACT DETAILS & NOTES --- */}
      {contactModalInst && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="contact-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  Institute Contact Details
                </h3>
                <p className="text-xs text-light-muted mt-0.5">{contactModalInst.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setContactModalInst(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-light mb-1">
                  Owner / Contact Person
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Sharma"
                  value={contactForm.contact_person}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, contact_person: e.target.value })
                  }
                  className="field"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-light mb-1">
                  Contact / Billing Email
                </label>
                <input
                  type="email"
                  placeholder="owner@academy.in"
                  value={contactForm.contact_email}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, contact_email: e.target.value })
                  }
                  className="field"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Owner WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={contactForm.contact_whatsapp}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, contact_whatsapp: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Office / Call Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={contactForm.contact_phone}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, contact_phone: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-light mb-1">Address / City</label>
                <input
                  type="text"
                  placeholder="Pune, Maharashtra"
                  value={contactForm.address}
                  onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                  className="field"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-light mb-1">
                  Operator Notes (Private)
                </label>
                <textarea
                  rows={2}
                  placeholder="Custom rate, Gupshup app name, billing notes..."
                  value={contactForm.operator_notes}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, operator_notes: e.target.value })
                  }
                  className="field"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setContactModalInst(null)}
                  className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingContact}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingContact ? "Saving..." : "Save Details"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: RECORD PAYMENT --- */}
      {showPaymentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-lg p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3
                  id="record-payment-modal-title"
                  className="text-[22px] font-extrabold tracking-[-0.02em] text-light"
                >
                  Record Subscription Payment
                </h3>
                <p className="text-xs text-light-muted mt-0.5">
                  Log UPI / Bank / Cash / Cheque payment and optionally extend the institute cycle
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowPaymentModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-light mb-1">Institute</label>
                <select
                  required
                  value={paymentForm.institute_id}
                  onChange={(e) => {
                    const inst = institutes.find((i) => i.id === e.target.value) || null;
                    setPaymentForm(buildPaymentFormForInstitute(inst));
                  }}
                  className="field"
                >
                  <option value="">Select institute...</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} ({inst.plan_tier || "starter"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Plan Tier</label>
                  <select
                    value={paymentForm.plan_tier}
                    onChange={(e) => {
                      const tier = e.target.value;
                      setPaymentForm({
                        ...paymentForm,
                        plan_tier: tier,
                        amount_inr:
                          getPlanDetails(tier).price_inr !== undefined
                            ? String(getPlanDetails(tier).price_inr)
                            : paymentForm.amount_inr,
                      });
                    }}
                    className="field"
                  >
                    <option value="starter">Starter</option>
                    <option value="growth">Growth</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise (legacy)</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-light mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={paymentForm.amount_inr}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount_inr: e.target.value })}
                    className="field tnum"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-light mb-1">Status</label>
                  <select
                    value={paymentForm.status}
                    onChange={(e) => setPaymentForm({ ...paymentForm, status: e.target.value })}
                    className="field"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Payment Method</label>
                  <select
                    value={paymentForm.payment_method}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, payment_method: e.target.value })
                    }
                    className="field"
                  >
                    <option value="upi">UPI / GPay / PhonePe</option>
                    <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    UTR / Transaction Ref
                  </label>
                  <input
                    type="text"
                    placeholder="UPI ref or receipt #"
                    value={paymentForm.reference_no}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Period Start</label>
                  <input
                    type="date"
                    value={paymentForm.billing_period_start}
                    onChange={(e) => {
                      const s = e.target.value;
                      setPaymentForm({
                        ...paymentForm,
                        billing_period_start: s,
                        billing_period_end: advanceBillingYear(s) || paymentForm.billing_period_end,
                      });
                    }}
                    className="field tnum"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Period End</label>
                  <input
                    type="date"
                    value={paymentForm.billing_period_end}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, billing_period_end: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Limit Override (Opt)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Keep / default"
                    value={paymentForm.msg_limit_override}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, msg_limit_override: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
              </div>

              <div className="space-y-2 p-3 rounded-lg bg-surface-2 border border-light/10 text-xs">
                <label
                  className={`flex items-center gap-2 ${
                    paymentForm.status !== "paid" ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={paymentForm.status !== "paid"}
                    checked={paymentForm.renew_cycle}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, renew_cycle: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-light/20 accent-accent"
                  />
                  <span>Activate / extend institute cycle to these dates</span>
                </label>
                <label
                  className={`flex items-center gap-2 ${
                    paymentForm.status !== "paid" ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={paymentForm.status !== "paid"}
                    checked={paymentForm.reset_usage}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, reset_usage: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-light/20 accent-accent"
                  />
                  <span>Reset yearly credit usage counter to 0</span>
                </label>
                <label
                  className={`flex items-center gap-2 ${
                    paymentForm.status !== "paid" ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={paymentForm.status !== "paid"}
                    checked={paymentForm.auto_renew}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, auto_renew: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-light/20 accent-accent"
                  />
                  <span>Keep auto-renewing every month until manually stopped</span>
                </label>
                {paymentForm.status !== "paid" && (
                  <p className="text-[11px] text-light-muted pt-0.5">
                    Cycle renewal, usage reset, and auto-renew apply only when status is Paid.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-light mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional payment note..."
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="field"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingPayment ? "Recording..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: WHATSAPP GATEWAY CREDENTIALS (GUPSHUP / META) --- */}
      {metaModalInst && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="meta-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="meta-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  WhatsApp Sender
                </h3>
                <p className="text-xs text-light-muted mt-0.5">{metaModalInst.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setMetaModalInst(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMetaCredentials} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-light mb-1">
                  WhatsApp sending name
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={metaForm.whatsapp_sender_mode === "shared"}
                    onClick={() => setMetaForm({ ...metaForm, whatsapp_sender_mode: "shared" })}
                    className={`text-left px-3 py-2.5 min-h-[44px] rounded-lg border text-xs ${
                      metaForm.whatsapp_sender_mode === "shared"
                        ? "bg-accent-soft text-light border-accent/40"
                        : "bg-deep text-light-muted border-light/15 hover:border-light/30"
                    }`}
                  >
                    <span className="block font-medium">{BRAND_FACTS.name} (shared)</span>
                    <span className="block text-[11px] mt-0.5 opacity-80">
                      One verified number, nothing to set up per institute
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={metaForm.whatsapp_sender_mode === "custom"}
                    onClick={() => setMetaForm({ ...metaForm, whatsapp_sender_mode: "custom" })}
                    className={`text-left px-3 py-2.5 min-h-[44px] rounded-lg border text-xs ${
                      metaForm.whatsapp_sender_mode === "custom"
                        ? "bg-accent-soft text-light border-accent/40"
                        : "bg-deep text-light-muted border-light/15 hover:border-light/30"
                    }`}
                  >
                    <span className="block font-medium">Own name via Gupshup</span>
                    <span className="block text-[11px] mt-0.5 opacity-80">
                      Own number and display name
                    </span>
                  </button>
                </div>
              </div>

              {metaForm.whatsapp_sender_mode === "custom" ? (
                <>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">
                    Own number provider
                  </label>
                <select
                  value={metaForm.whatsapp_provider}
                  onChange={(e) =>
                    setMetaForm({ ...metaForm, whatsapp_provider: e.target.value })
                  }
                  className="field"
                >
                  <option value="gupshup">Gupshup App (Recommended)</option>
                  <option value="meta">Meta Cloud API (Direct)</option>
                </select>
              </div>

              {metaForm.whatsapp_provider === "gupshup" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-light mb-1">
                        Gupshup App Name
                      </label>
                      <input
                        type="text"
                        placeholder="coachingpulse_apex"
                        value={metaForm.gupshup_app_name}
                        onChange={(e) =>
                          setMetaForm({ ...metaForm, gupshup_app_name: e.target.value })
                        }
                        className="field tnum"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-light mb-1">
                        Gupshup App ID (Opt)
                      </label>
                      <input
                        type="text"
                        placeholder="uuid-..."
                        value={metaForm.gupshup_app_id}
                        onChange={(e) =>
                          setMetaForm({ ...metaForm, gupshup_app_id: e.target.value })
                        }
                        className="field tnum"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-light mb-1">
                      Source WhatsApp Number (with 91)
                    </label>
                    <input
                      type="text"
                      placeholder="919876543210"
                      value={metaForm.gupshup_source_number}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, gupshup_source_number: e.target.value })
                      }
                      className="field tnum"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-light mb-1">
                      Gupshup API Key
                    </label>
                    <input
                      type="password"
                      placeholder={
                        metaModalInst.gupshup_api_key
                          ? "Leave blank to keep existing API key"
                          : "sk_..."
                      }
                      value={metaForm.gupshup_api_key}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, gupshup_api_key: e.target.value })
                      }
                      className="field tnum"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-light mb-1">
                      Meta Phone Number ID
                    </label>
                    <input
                      type="text"
                      placeholder="1092837465..."
                      value={metaForm.phone_number_id}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, phone_number_id: e.target.value })
                      }
                      className="field tnum"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-light mb-1">
                      Permanent Meta Access Token
                    </label>
                    <input
                      type="password"
                      placeholder={
                        metaModalInst.whatsapp_token
                          ? "Leave blank to keep existing token"
                          : "EAAB..."
                      }
                      value={metaForm.whatsapp_token}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, whatsapp_token: e.target.value })
                      }
                      className="field tnum"
                    />
                  </div>
                </>
              )}
                </>
              ) : (
                <div className="p-3 rounded-lg bg-surface-2 border border-light/10 text-[11px] text-light-muted">
                  Sends from the shared {BRAND_FACTS.name} number. Credentials live in the server
                  environment, so there is nothing to paste for this institute. Switch to
                  the Own name via Gupshup option whenever the school wants its own number.
                </div>
              )}

              <div className="p-3 rounded-lg bg-surface-2 border border-light/10 text-[11px] space-y-1">
                <div className="font-medium text-light">Webhook URL (set inside Gupshup App Settings):</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="tnum text-light truncate">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/api/whatsapp/webhook`
                      : "/api/whatsapp/webhook"}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        `${typeof window !== "undefined" ? window.location.origin : ""}/api/whatsapp/webhook`,
                        "Webhook URL"
                      )
                    }
                    className="px-2 py-1 rounded bg-deep border border-light/20 text-light font-medium shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMetaModalInst(null)}
                  className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingMeta ? "Saving..." : "Save Gateway"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: 1-CLICK INVITE / SETUP LINK --- */}
      {inviteResultModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-result-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="invite-result-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  Admin Setup Link Ready
                </h3>
                <p className="text-xs text-light-muted mt-0.5">
                  {inviteResultModal.instituteName} · {inviteResultModal.email}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setInviteResultModal(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-deep border border-light/10 rounded-lg tnum text-[11px] break-all text-light max-h-28 overflow-y-auto">
              {inviteResultModal.link}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCopyText(inviteResultModal.link, "Setup Link")}
                className="min-h-[44px] px-3 bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20 inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>

              <a
                href={inviteResultModal.whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 btn-solid rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Send on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <OnboardInstituteModal
        isOpen={showOnboardModal}
        onClose={() => setShowOnboardModal(false)}
        initialForm={onboardForm}
        submitting={onboarding}
        error={onboardError}
        onSubmit={handleOnboardSubmit}
      />

      {/* --- MODAL: LOG DEMO LEAD --- */}
      {showLogDemoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-demo-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div className="flex justify-between items-start border-b border-light/10 pb-3">
              <div>
                <h3 id="log-demo-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                  Log Walkthrough Lead
                </h3>
                <p className="text-xs text-light-muted mt-0.5">
                  Records an inbound lead via <span className="tnum">/api/demo-requests</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowLogDemoModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDemoLead} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-light mb-1">Institute Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vidya Coaching Centre"
                  value={demoForm.institute_name}
                  onChange={(e) => setDemoForm({ ...demoForm, institute_name: e.target.value })}
                  className="field"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Contact Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={demoForm.contact_name}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_name: e.target.value })}
                    className="field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 9876543210"
                    value={demoForm.contact_phone}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_phone: e.target.value })}
                    className="field tnum"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    placeholder="contact@institute.in"
                    value={demoForm.contact_email}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_email: e.target.value })}
                    className="field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-light mb-1">Student Estimate</label>
                  <select
                    value={demoForm.student_count_estimate}
                    onChange={(e) =>
                      setDemoForm({ ...demoForm, student_count_estimate: e.target.value })
                    }
                    className="field"
                  >
                    <option value="Under 50">Under 50</option>
                    <option value="50-200">50-200</option>
                    <option value="200-500">200-500</option>
                    <option value="500+">500+</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-light mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional walkthrough notes..."
                  value={demoForm.notes}
                  onChange={(e) => setDemoForm({ ...demoForm, notes: e.target.value })}
                  className="field"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogDemoModal(false)}
                  className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDemo}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingDemo ? "Saving..." : "Save Lead"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: CONFIRM SUSPEND / ACTIVATE INSTITUTE --- */}
      {suspendModalInst && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="suspend-modal-title"
          className="fixed inset-0 z-50 bg-deep/80 flex items-start sm:items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="w-full rounded-[10px] border border-light/15 bg-surface-1 max-w-md p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto shadow-modal">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center border ${
                suspendModalInst.is_active
                  ? "bg-danger-soft border-danger/25 text-danger"
                  : "bg-accent-soft border-accent/25 text-light"
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div>
              <h3 id="suspend-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                {suspendModalInst.is_active
                  ? `Suspend "${suspendModalInst.name}"?`
                  : `Reactivate "${suspendModalInst.name}"?`}
              </h3>
              <p className="text-xs text-light-muted mt-1.5 leading-relaxed">
                {suspendModalInst.is_active ? (
                  <>
                    Suspending this institute will immediately block staff and admin logins and
                    pause scheduled automated dispatches.{" "}
                    <strong className="text-light">No student or fee data will be deleted.</strong>{" "}
                    You can reactivate anytime.
                  </>
                ) : (
                  <>
                    Reactivating will restore full portal access for teachers and institute
                    administrators, enabling live student management and WhatsApp dispatches.
                  </>
                )}
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSuspendModalInst(null)}
                className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
              >
                Cancel
              </button>
              <HoldToConfirm
                onConfirm={() => executeToggleInstitute(suspendModalInst)}
                disabled={suspending}
                className="flex-1"
              >
                {suspending
                  ? "Updating..."
                  : suspendModalInst.is_active
                  ? "Hold to suspend"
                  : "Hold to reactivate"}
              </HoldToConfirm>
            </div>
          </div>
        </div>
      )}

      {purgeModalInst && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-deep/85 p-4 modal-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purge-modal-title"
        >
          <form
            onSubmit={handlePermanentPurge}
            className="w-full max-w-md rounded-[12px] border border-danger/35 bg-surface-1 p-6 space-y-4 shadow-modal"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-danger-soft text-danger border border-danger/30">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <button
                type="button"
                aria-label="Close purge modal"
                onClick={() => {
                  setPurgeModalInst(null);
                  setPurgeConfirmSlug("");
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-light-muted hover:text-light hover:bg-surface-2"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <h3 id="purge-modal-title" className="text-[22px] font-extrabold tracking-[-0.02em] text-light">
                Permanently purge &quot;{purgeModalInst.name}&quot;?
              </h3>
              <p className="text-xs text-light-muted mt-1.5 leading-relaxed">
                This fulfills DPDP / offboarding erasure and <strong className="text-danger">cannot be undone</strong>.
                All students, attendance logs, marks, fee invoices, payments, uploaded logos, and tenant
                login accounts will be permanently deleted.
              </p>
            </div>

            <div>
              <label htmlFor="purge-confirm-slug" className="block text-xs font-medium text-light mb-1.5">
                Type <span className="tnum font-bold text-danger">{purgeModalInst.slug}</span> to confirm
              </label>
              <input
                id="purge-confirm-slug"
                type="text"
                autoComplete="off"
                placeholder={purgeModalInst.slug}
                value={purgeConfirmSlug}
                onChange={(e) => setPurgeConfirmSlug(e.target.value)}
                className="field tnum"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPurgeModalInst(null);
                  setPurgeConfirmSlug("");
                }}
                className="flex-1 min-h-[44px] bg-surface-2 hover:bg-surface-3 text-light rounded-lg text-xs font-medium border border-light/20"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={purging || purgeConfirmSlug.trim() !== purgeModalInst.slug}
                className="flex-1 min-h-[44px] rounded-lg bg-danger px-3 text-xs font-bold text-light hover:bg-danger/90 disabled:opacity-40"
              >
                {purging ? "Purging..." : "Purge Permanently"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
