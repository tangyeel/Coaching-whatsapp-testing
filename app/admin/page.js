"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { formatDate, normalizePhone } from "@/lib/utils";
import { toast } from "@/components/Toast";
import { getPlanDetails } from "@/lib/plans";
import { BRAND_FACTS } from "@/lib/content";
import { inferSenderMode } from "@/lib/senderMode.mjs";
import { advanceBillingYear, resolveEffectiveLimit, getEffectiveUsedForCurrentMonth } from "@/lib/quota.mjs";
import { School, Activity, X, Copy, AlertTriangle, FileText, Inbox, BarChart3, CreditCard, MessageCircle, RotateCcw, Bell } from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import PortalShell from "@/components/portal/PortalShell";
import HoldToConfirm from "@/components/ui/HoldToConfirm";
import TenantDirectory from "@/components/admin/TenantDirectory";
import BranchGroups from "@/components/admin/BranchGroups";
import PlatformFinance from "@/components/admin/PlatformFinance";
import PlatformPayments from "@/components/admin/PlatformPayments";
import PlatformAlerts from "@/components/admin/PlatformAlerts";
import DemoRequests from "@/components/admin/DemoRequests";


const OnboardInstituteModal = dynamic(() => import("@/components/admin/OnboardInstituteModal"), { ssr: false });
const MessagingMetricsTab = dynamic(() => import("@/components/admin/MessagingMetricsTab"), { ssr: false });
const InspectInstituteDrawer = dynamic(() => import("@/components/admin/InspectInstituteDrawer"), { ssr: false });
const AdminAnalyticsTab = dynamic(() => import("@/components/admin/AdminAnalyticsTab"), { ssr: false });
const AdminOperatorTab = dynamic(() => import("@/components/admin/AdminOperatorTab"), { ssr: false });
const AdminAuditTab = dynamic(() => import("@/components/admin/AdminAuditTab"), { ssr: false });

const TABS = [
  { id: "tenants", label: "Tenants", icon: School },
  { id: "messaging", label: "Messaging & Cost", icon: Activity },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id:"branches",label:"Branch groups",icon:School },
  { id:"finance",label:"Platform finances",icon:CreditCard },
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
  const [inspectInst, setInspectInst] = useState(null);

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
    const admins=(inst.profiles||[]).filter(p=>p.role==="institute_admin" && p.is_active);
    const recipient=admins.length>1?window.prompt("Enter the active admin email for this setup link"):admins[0]?.email;
    const selected=admins.find(p=>p.email?.toLowerCase()===recipient?.trim().toLowerCase());
    if(!selected){toast.error("Select an active administrator email.");return;}
    setGeneratingInviteId(inst.id);
    try {
      const res = await fetch(`/api/admin/institutes/${inst.id}/invite-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({send_email:sendEmail,admin_id:selected.id}),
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
          <TenantDirectory {...{
            fetchInstitutes, fetchAnalytics, fetchDemoRequests, fetchAuditLogs,
            auditInstituteFilter, fetchPayments, paymentInstituteFilter, fetchAlerts,
            fetchOperatorNumbers, setOnboardForm, emptyOnboardForm, setOnboardError,
            setShowOnboardModal, activeTenants, totalTenants, messagesThisMonth,
            messagesPrevMonth, msgGrowth, unresolvedAlertsCount, newDemoCount,
            totalPlatformStudents, setActiveTab, search, setSearch,
            tierFilter, setTierFilter, TENANT_FILTERS, statusFilter,
            setStatusFilter, filteredInstitutes, institutes, copiedId,
            handleCopyLoginLink, handleGenerateInviteLink, generatingInviteId, openProviderModal,
            openQuotaModal, setInspectInst, openContactModal, openPaymentModal,
            quickRenewingId, handleQuickRenew, openRenewalWhatsApp, setSuspendModalInst,
            setPurgeModalInst, setPurgeConfirmSlug,
          }} />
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
        {activeTab==="branches"&&<BranchGroups institutes={institutes}/>}
        {activeTab==="finance"&&<PlatformFinance/>}
        {activeTab === "payments" && (
          <PlatformPayments {...{
            paymentInstituteFilter, setPaymentInstituteFilter, fetchPayments, institutes,
            openPaymentModal, paymentSummary, loadingPayments, payments,
            instituteNameById, markingPaymentId, handleUpdatePaymentStatus,
          }} />
        )}

        {/* ============================================================ */}
        {/* TAB 3: GUPSHUP DELIVERY, FAILURE & QUOTA ALERTS              */}
        {/* ============================================================ */}
        {activeTab === "alerts" && (
          <PlatformAlerts {...{
            fetchAlerts, loadingAlerts, alerts, handleResolveAlert,
            instituteNameById, formatTimestamp, institutes, openQuotaModal,
          }} />
        )}

        {/* ============================================================ */}
        {/* TAB 4: PLATFORM ANALYTICS                                    */}
        {/* ============================================================ */}
        {activeTab === "analytics" && (
          <AdminAnalyticsTab
            analytics={analytics}
            loadingAnalytics={loadingAnalytics}
            onReload={fetchAnalytics}
            onOpenAudit={() => setActiveTab("audit")}
            formatTimestamp={formatTimestamp}
          />
        )}

        {/* ============================================================ */}
        {/* TAB 5: OPERATOR WHATSAPP BOT                                 */}
        {/* ============================================================ */}
        {activeTab === "operator" && (
          <AdminOperatorTab
            operatorNumbers={operatorNumbers}
            operatorForm={operatorForm}
            setOperatorForm={setOperatorForm}
            loadingOperator={loadingOperator}
            savingOperator={savingOperator}
            removingOperatorId={removingOperatorId}
            operatorWarning={operatorWarning}
            onReload={fetchOperatorNumbers}
            onAddNumber={handleAddOperatorNumber}
            onRemoveNumber={handleRemoveOperatorNumber}
            formatTimestamp={formatTimestamp}
          />
        )}

        {activeTab === "demos" && (
          <DemoRequests {...{
            fetchDemoRequests, loadingDemos, setDemoForm, EMPTY_DEMO_FORM,
            setShowLogDemoModal, demoWarning, demoRequests, DEMO_STATUS_META,
            handleCopyText, formatTimestamp, handleUpdateDemoStatus, onboardingLeadId,
            handleOneClickOnboard, handleConvertDemoToOnboard,
          }} />
        )}

        {/* ============================================================ */}
        {/* TAB 7: AUDIT LOG VIEWER                                      */}
        {/* ============================================================ */}
        {activeTab === "audit" && (
          <AdminAuditTab
            auditLogs={auditLogs}
            loadingAudit={loadingAudit}
            auditWarning={auditWarning}
            auditInstituteFilter={auditInstituteFilter}
            institutes={institutes}
            instituteNameById={instituteNameById}
            onFilterChange={(val) => {
              setAuditInstituteFilter(val);
              fetchAuditLogs(val);
            }}
            onReload={() => fetchAuditLogs(auditInstituteFilter)}
            formatTimestamp={formatTimestamp}
          />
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
      <InspectInstituteDrawer
        institute={inspectInst}
        onClose={() => setInspectInst(null)}
      />
    </>
  );
}
