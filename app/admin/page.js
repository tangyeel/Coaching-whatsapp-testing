"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { formatDate } from "@/lib/utils";
import { toast } from "@/components/Toast";
import { PLANS } from "@/lib/plans";
import { formatCurrency } from "@/lib/money.mjs";
import {
  advanceBillingMonth,
  resolveEffectiveLimit,
  getEffectiveUsedForCurrentMonth,
} from "@/lib/quota.mjs";
import {
  ShieldCheck,
  Plus,
  School,
  Users,
  AlertCircle,
  CheckCircle2,
  Search,
  KeyRound,
  Activity,
  Sliders,
  MessageSquare,
  TrendingUp,
  TrendingDown,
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
  Calendar,
  MessageCircle,
  RotateCcw,
  Bell,
  Link2,
} from "lucide-react";
import useDialogKeys from "@/components/ui/useDialogKeys";
import PortalSkeleton from "@/components/ui/PortalSkeleton";

const TABS = [
  { id: "tenants", label: "Tenants Ledger", icon: School },
  { id: "payments", label: "Payments & Billing", icon: CreditCard },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "demos", label: "Demo Requests", icon: Inbox },
  { id: "audit", label: "Audit Log", icon: FileText },
];

const TENANT_FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "suspended", label: "Suspended" },
  { id: "dormant", label: "Dormant" },
  { id: "no_creds", label: "Needs Meta Creds" },
];

const DEMO_STATUS_META = {
  new: {
    label: "New",
    badge: "bg-ochre-soft text-ochre-ink border-ochre/20",
    accent: "border-l-ochre",
  },
  contacted: {
    label: "Contacted",
    badge: "bg-well text-ink border-rule-strong",
    accent: "border-l-ink-muted",
  },
  converted: {
    label: "Converted",
    badge: "bg-stamp-soft text-stamp-ink border-stamp/20",
    accent: "border-l-stamp",
  },
  archived: {
    label: "Archived",
    badge: "bg-well text-ink-subtle border-rule",
    accent: "border-l-rule-strong",
  },
};

const TODAY_ISO = new Date().toISOString().split("T")[0];

const EMPTY_ONBOARD_FORM = {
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
  current_period_start: TODAY_ISO,
  current_period_end: advanceBillingMonth(TODAY_ISO),
  auto_renew: true,
};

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
  return hasGupshup || hasMeta;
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
  const [showLogDemoModal, setShowLogDemoModal] = useState(false);
  const [demoForm, setDemoForm] = useState(EMPTY_DEMO_FORM);
  const [savingDemo, setSavingDemo] = useState(false);

  // Onboard New Institute Modal
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD_FORM);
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
  const [paymentForm, setPaymentForm] = useState({
    institute_id: "",
    plan_tier: "starter",
    amount_inr: "1499",
    payment_method: "upi",
    reference_no: "",
    status: "paid",
    billing_period_start: TODAY_ISO,
    billing_period_end: advanceBillingMonth(TODAY_ISO),
    msg_limit_override: "",
    renew_cycle: true,
    reset_usage: true,
    auto_renew: true,
    notes: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);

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

  // Link copy feedback state & Suspend confirm modal
  const [copiedId, setCopiedId] = useState(null);
  const [suspendModalInst, setSuspendModalInst] = useState(null);
  const [suspending, setSuspending] = useState(false);
  const tabRefs = useRef({});

  const fetchInstitutes = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/institutes?stats=true");
      const json = await res.json();
      if (json.success && json.institutes) {
        setInstitutes(json.institutes);
        setPlatformStats(json.platform);
      } else if (json.data) {
        setInstitutes(json.data);
      }
    } catch (err) {
      console.error(err);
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
      const supabase = createClient();
      const { data, error } = await supabase
        .from("demo_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) {
        setDemoWarning(error.message);
        setDemoRequests([]);
      } else {
        setDemoRequests(data || []);
      }
    } catch (err) {
      setDemoWarning(err.message || "Unable to load demo requests");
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
      }
    } catch (err) {
      console.error(err);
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
  useDialogKeys(showOnboardModal, () => setShowOnboardModal(false));
  useDialogKeys(showLogDemoModal, () => setShowLogDemoModal(false));
  useDialogKeys(Boolean(suspendModalInst), () => setSuspendModalInst(null));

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
    }
    init();
  }, [router, fetchInstitutes, fetchAnalytics, fetchDemoRequests, fetchAuditLogs, fetchPayments, fetchAlerts]);

  function handleTabListKeyDown(e) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const focusedIndex = TABS.findIndex((t) => tabRefs.current[t.id] === e.target);
    const activeIndex = TABS.findIndex((t) => t.id === activeTab);
    const baseIndex = focusedIndex >= 0 ? focusedIndex : Math.max(0, activeIndex);
    let nextIndex = baseIndex;
    if (e.key === "ArrowRight") {
      nextIndex = (baseIndex + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (baseIndex - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TABS.length - 1;
    }
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  }

  async function handleOnboard(e) {
    e.preventDefault();
    setOnboarding(true);
    setOnboardError("");

    try {
      const res = await fetch("/api/admin/institutes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(onboardForm),
      });

      const json = await res.json();
      if (json.success) {
        setShowOnboardModal(false);
        setOnboardForm(EMPTY_ONBOARD_FORM);
        fetchInstitutes();
        fetchAnalytics();
        if (json.inviteLink) {
          setInviteResultModal({
            instituteName: json.institute?.name || "Institute",
            email: onboardForm.email,
            link: json.inviteLink,
            whatsappShareUrl: `https://wa.me/${String(
              onboardForm.contact_whatsapp || onboardForm.contact_phone || ""
            ).replace(/\D/g, "")}?text=${encodeURIComponent(
              `Hello, here is your portal setup link for ${json.institute?.name}: ${json.inviteLink}`
            )}`,
          });
        }
        toast.success(json.message || "Institute onboarded successfully.");
      } else {
        setOnboardError(json.error || "Onboarding failed");
      }
    } catch (err) {
      setOnboardError(err.message || "An unexpected error occurred");
    } finally {
      setOnboarding(false);
    }
  }

  function openQuotaModal(inst) {
    const today = new Date().toISOString().split("T")[0];
    const start = inst.current_period_start ? String(inst.current_period_start).slice(0, 10) : today;
    const end = inst.current_period_end
      ? String(inst.current_period_end).slice(0, 10)
      : advanceBillingMonth(start);

    setSelectedInstForQuota(inst);
    setQuotaForm({
      plan_tier: inst.plan_tier || "starter",
      msg_limit_override:
        inst.msg_limit_override !== null && inst.msg_limit_override !== undefined
          ? String(inst.msg_limit_override)
          : "",
      messages_sent_this_month: String(inst.messages_sent_this_month ?? 0),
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

  function openPaymentModal(inst = null) {
    const targetInst = inst || institutes[0] || null;
    const tier = targetInst?.plan_tier || "starter";
    const defaultPrice = PLANS[tier]?.price_inr ?? 1499;
    const today = new Date().toISOString().split("T")[0];
    const start =
      targetInst?.current_period_end && targetInst.current_period_end >= today
        ? String(targetInst.current_period_end).slice(0, 10)
        : today;
    const end = advanceBillingMonth(start, targetInst?.billing_anchor_day);

    setPaymentForm({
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
      auto_renew: targetInst?.auto_renew !== false,
      notes: "",
    });
    setShowPaymentModal(true);
  }

  async function handleSaveQuota(e, action = null) {
    if (e) e.preventDefault();
    if (!selectedInstForQuota) return;
    setSavingQuota(true);

    try {
      const payload = action
        ? { action }
        : {
            plan_tier: quotaForm.plan_tier,
            msg_limit_override: quotaForm.msg_limit_override === "" ? null : quotaForm.msg_limit_override,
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
    try {
      const res = await fetch("/api/admin/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: payment.id, status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        fetchPayments(paymentInstituteFilter);
        toast.success(`Payment marked ${nextStatus}.`);
      } else {
        toast.error(json.error || "Update failed");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  function openProviderModal(inst) {
    setMetaModalInst(inst);
    setMetaForm({
      whatsapp_sender_mode:
        inst.whatsapp_sender_mode ||
        (inst.gupshup_app_name || (inst.whatsapp_token && inst.phone_number_id) ? "custom" : "shared"),
      whatsapp_provider: inst.whatsapp_provider || (inst.phone_number_id && !inst.gupshup_app_name ? "meta" : "gupshup"),
      gupshup_api_key: "",
      gupshup_app_name: inst.gupshup_app_name || "",
      gupshup_app_id: inst.gupshup_app_id || "",
      gupshup_source_number: inst.gupshup_source_number || inst.contact_phone || "",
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
        gupshup_app_name: metaForm.gupshup_app_name.trim() || null,
        gupshup_app_id: metaForm.gupshup_app_id.trim() || null,
        gupshup_source_number: metaForm.gupshup_source_number.trim() || null,
        phone_number_id: metaForm.phone_number_id.trim() || null,
      };
      if (metaForm.gupshup_api_key.trim() !== "") {
        payload.gupshup_api_key = metaForm.gupshup_api_key.trim();
      }
      if (metaForm.whatsapp_token.trim() !== "") {
        payload.whatsapp_token = metaForm.whatsapp_token.trim();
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
      const supabase = createClient();
      const { error } = await supabase
        .from("demo_requests")
        .update({ status: nextStatus })
        .eq("id", lead.id);

      if (error) {
        toast.error(error.message);
        return;
      }
      setDemoRequests((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, status: nextStatus } : item))
      );
      toast.success(`Lead marked ${nextStatus}.`);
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
    setOnboardForm({
      ...EMPTY_ONBOARD_FORM,
      name: lead.institute_name || "",
      admin_name: lead.contact_name || "",
      email: lead.contact_email || "",
      contact_phone: lead.contact_phone || "",
    });
    setOnboardError("");
    setShowOnboardModal(true);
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

  const filteredInstitutes = institutes.filter((inst) => {
    const query = search.trim().toLowerCase();
    const adminEmail = inst.profiles?.find((p) => p.role === "institute_admin")?.email || "";
    const matchesSearch =
      !query ||
      inst.name?.toLowerCase().includes(query) ||
      inst.slug?.toLowerCase().includes(query) ||
      adminEmail.toLowerCase().includes(query);

    const hasCreds = hasWhatsAppCredentials(inst);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && inst.is_active) ||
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
      return acc + (PLANS[tier]?.price_inr || 0);
    }, 0);

  const newDemoCount = demoRequests.filter((d) => d.status === "new").length;
  const needsCredsTenants = institutes.filter((inst) => !hasWhatsAppCredentials(inst)).length;

  if (loading) {
    return <PortalSkeleton label="Loading platform ledger" tiles={4} />;
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Navbar profile={profile} institute={{ name: "Global Admin Platform" }} />

      <main
        id="main-content"
        tabIndex={-1}
        className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6"
      >
        {/* Header Bar */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-5 border-b border-rule">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-stamp-ink">
              <ShieldCheck className="w-3.5 h-3.5 text-stamp-ink" />
              <span>Global Operator Ledger · Multi-Tenant RLS</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight mt-1">
              Platform Institutes &amp; Tenants
            </h1>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              Tenant provisioning, WhatsApp quota governance, Meta Phone Number IDs, and demo intake.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                fetchInstitutes();
                fetchAnalytics();
                fetchDemoRequests();
                fetchAuditLogs(auditInstituteFilter);
                fetchPayments(paymentInstituteFilter);
                fetchAlerts();
                toast.info("Platform data refreshed");
              }}
              title="Refresh all platform data"
              className="inline-flex items-center justify-center gap-1.5 px-3 min-w-[44px] min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-lg text-xs font-medium text-ink-muted hover:text-ink"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnboardForm(EMPTY_ONBOARD_FORM);
                setOnboardError("");
                setShowOnboardModal(true);
              }}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 min-h-[44px] btn-solid text-xs font-medium rounded-lg border border-stamp"
            >
              <Plus className="w-4 h-4" />
              <span>Onboard Institute</span>
            </button>
          </div>
        </header>

        {/* Platform pulse: the first thing an operator reads */}
        <section
          aria-label="Platform pulse"
          className="relative panel-strong card-iris overflow-hidden px-5 py-5 sm:px-6"
        >
          <div className="min-w-0 space-y-1.5">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-stamp-ink">
                <span
                  className="pulse-dot inline-block h-2 w-2 rounded-full bg-stamp"
                  aria-hidden="true"
                />
                Live platform pulse
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-medium text-ink tracking-tight">
                {activeTenants} of {totalTenants} institutes active
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                {messagesThisMonth.toLocaleString("en-IN")} WhatsApp messages this month
                {messagesPrevMonth > 0
                  ? ` (${msgGrowth > 0 ? "+" : ""}${msgGrowth}% vs last month)`
                  : ""}
                .{" "}
                {unresolvedAlertsCount > 0
                  ? `${unresolvedAlertsCount} delivery alert${unresolvedAlertsCount === 1 ? "" : "s"} need attention.`
                  : "All delivery alerts are clear."}
              </p>
            </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("alerts")}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 rounded-full bg-sheet border border-rule-strong text-[11px] font-semibold text-ink hover:bg-well"
            >
              <Bell
                className={`w-3.5 h-3.5 ${unresolvedAlertsCount > 0 ? "text-terracotta-ink" : "text-stamp-ink"}`}
                aria-hidden="true"
              />
              Review alerts
              <span className="font-mono tnum text-ink-muted">{unresolvedAlertsCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("demos")}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 rounded-full bg-sheet border border-rule-strong text-[11px] font-semibold text-ink hover:bg-well"
            >
              <Inbox className="w-3.5 h-3.5 text-ochre-ink" aria-hidden="true" />
              New demos
              <span className="font-mono tnum text-ink-muted">{newDemoCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("dormant");
                setActiveTab("tenants");
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 rounded-full bg-sheet border border-rule-strong text-[11px] font-semibold text-ink hover:bg-well"
            >
              <TrendingDown className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              Dormant tenants
              <span className="font-mono tnum text-ink-muted">{dormantTenants}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("no_creds");
                setActiveTab("tenants");
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 rounded-full bg-sheet border border-rule-strong text-[11px] font-semibold text-ink hover:bg-well"
            >
              <KeyRound className="w-3.5 h-3.5 text-stamp-ink" aria-hidden="true" />
              Needs WhatsApp creds
              <span className="font-mono tnum text-ink-muted">{needsCredsTenants}</span>
            </button>
          </div>
        </section>

        {/* Overview KPI Strip */}
        <section aria-label="Platform Overview" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-4 panel col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Active MRR</span>
              <IndianRupee className="w-3.5 h-3.5 text-stamp-ink" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              ₹{totalMRR.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-ink-muted mt-1 tnum">
              Monthly active run-rate
            </div>
          </div>

          <div className="p-4 panel">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Institutes</span>
              <School className="w-3.5 h-3.5 text-ink-muted" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">{totalTenants}</div>
            <div className="text-[11px] text-stamp-ink mt-1 font-medium tnum">
              {activeTenants} active · {Math.max(0, totalTenants - activeTenants)} suspended
            </div>
          </div>

          <div className="p-4 panel">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Students</span>
              <Users className="w-3.5 h-3.5 text-ink-muted" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              {totalPlatformStudents.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-ink-muted mt-1 tnum">
              Across {totalPlatformTeachers} active faculty
            </div>
          </div>

          <div className="p-4 panel">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">WhatsApp (Mo)</span>
              <MessageSquare className="w-3.5 h-3.5 text-stamp-ink" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              {messagesThisMonth.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-ink-muted mt-1 flex items-center gap-1 tnum">
              {msgGrowth >= 0 ? (
                <span className="text-stamp-ink inline-flex items-center gap-0.5 font-medium">
                  <TrendingUp className="w-3 h-3" /> +{msgGrowth}%
                </span>
              ) : (
                <span className="text-terracotta-ink inline-flex items-center gap-0.5 font-medium">
                  <TrendingDown className="w-3 h-3" /> {msgGrowth}%
                </span>
              )}
              <span>vs {messagesPrevMonth.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <div className="p-4 panel col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">
                Gupshup Spend / Alerts
              </span>
              <Bell
                className={`w-3.5 h-3.5 ${
                  unresolvedAlertsCount > 0 ? "text-terracotta-ink" : "text-stamp-ink"
                }`}
              />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              {formatCurrency(platformStats?.totalEstimatedCostPaise || 0)}
            </div>
            <div className="text-[11px] mt-1 font-medium tnum">
              {unresolvedAlertsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("alerts")}
                  className="text-terracotta-ink hover:underline"
                >
                  {unresolvedAlertsCount} unresolved alert{unresolvedAlertsCount === 1 ? "" : "s"} →
                </button>
              ) : (
                <span className="text-stamp-ink">
                  {dormantTenants > 0 ? `${dormantTenants} dormant` : "0 active alerts"}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Admin Console Views"
            onKeyDown={handleTabListKeyDown}
            className="inline-flex items-center gap-1 p-1 bg-well border border-rule rounded-xl overflow-x-auto max-w-full"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`admin-tab-${tab.id}`}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`admin-tabpanel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-md text-xs font-medium whitespace-nowrap ${
                    isActive
                      ? "bg-stamp text-white shadow-glow"
                      : "text-ink-muted hover:text-ink hover:bg-paper/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === "tenants" && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tnum ${
                        isActive ? "bg-white/20 text-white" : "bg-sheet text-ink-muted border border-rule"
                      }`}
                    >
                      {institutes.length}
                    </span>
                  )}
                  {tab.id === "alerts" && unresolvedAlertsCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tnum ${
                        isActive ? "bg-terracotta text-white" : "bg-terracotta-soft text-terracotta-ink"
                      }`}
                    >
                      {unresolvedAlertsCount}
                    </span>
                  )}
                  {tab.id === "demos" && newDemoCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tnum ${
                        isActive ? "bg-ochre text-white" : "bg-ochre-soft text-ochre-ink"
                      }`}
                    >
                      {newDemoCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ============================================================ */}
        {/* TAB 1: TENANTS LEDGER                                        */}
        {/* ============================================================ */}
        {activeTab === "tenants" && (
          <section
            id="admin-tabpanel-tenants"
            role="tabpanel"
            aria-labelledby="admin-tab-tenants"
            className="space-y-4"
          >
            {/* Search + Status/Tier Filter Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 panel p-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Filter institutes by name, slug, or admin email"
                    placeholder="Filter by name, slug, or admin email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full bg-paper border border-rule-strong rounded-lg pl-9 pr-3 py-2 text-base sm:text-sm min-h-[44px] text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                  />
                </div>

                <select
                  aria-label="Filter by plan tier"
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[44px] text-ink focus:outline-none focus:border-stamp"
                >
                  <option value="all">All Tiers</option>
                  <option value="starter">Starter</option>
                  <option value="growth">Growth</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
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
                      className={`px-3 min-h-[44px] rounded-md text-xs font-medium border ${
                        active
                          ? "bg-stamp text-white border-stamp"
                          : "bg-paper text-ink-muted border-rule hover:border-rule-strong hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Hairline Ledger Table */}
            <div className="hidden md:block panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-well border-b border-rule text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                    <tr>
                      <th className="py-2.5 px-4">Institute &amp; Slug</th>
                      <th className="py-2.5 px-4">Director &amp; Access</th>
                      <th className="py-2.5 px-4">Plan &amp; Monthly Quota</th>
                      <th className="py-2.5 px-4">WhatsApp API</th>
                      <th className="py-2.5 px-4 text-center">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule text-sm">
                    {filteredInstitutes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-ink-muted text-xs">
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
                        const senderMode =
                          inst.whatsapp_sender_mode || (hasGupshup || hasMeta ? "custom" : "shared");
                        const hasWhatsApp = senderMode === "shared" || hasGupshup || hasMeta;
                        const activeProviderLabel =
                          senderMode === "shared"
                            ? "CoachingPulse"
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
                            ? "bg-terracotta"
                            : usagePct >= 80
                            ? "bg-ochre"
                            : "bg-stamp";

                        const isCopied = copiedId === inst.id;

                        return (
                          <tr
                            key={inst.id}
                            className="hover:bg-paper/80 transition-colors min-h-[48px]"
                          >
                            <td className="py-2.5 px-4 align-middle">
                              <div className="flex items-center gap-2.5">
                                {inst.logo_url ? (
                                  <img
                                    src={inst.logo_url}
                                    alt=""
                                    className="w-8 h-8 rounded object-contain bg-paper border border-rule p-0.5 shrink-0"
                                  />
                                ) : (
                                  <div
                                    className="w-8 h-8 rounded flex items-center justify-center text-xs font-serif font-semibold text-white shrink-0 border border-black/10"
                                    style={{ backgroundColor: inst.banner_color || "#4F46E5" }}
                                  >
                                    {inst.name?.[0] || "I"}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-medium text-ink text-sm leading-snug truncate max-w-[220px]">
                                    {inst.name}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    <span className="text-[11px] text-ink-muted font-mono">
                                      {inst.slug}
                                    </span>
                                    <span className="text-[11px] px-1.5 py-0.2 rounded bg-well text-ink-muted border border-rule font-mono tnum">
                                      {batchCount}b
                                    </span>
                                    <span className="text-[11px] px-1.5 py-0.2 rounded bg-well text-ink-muted border border-rule font-mono tnum">
                                      {studentCount}s
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-4 align-middle">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-mono text-ink truncate max-w-[190px]">
                                  {inst.contact_email || adminProfile?.email || "Unassigned"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyLoginLink(inst)}
                                  title="Copy Portal Login URL"
                                  aria-label={`Copy Portal Login URL for ${inst.name}`}
                                  className="min-w-[44px] min-h-[44px] rounded text-ink-muted hover:text-ink hover:bg-well inline-flex items-center justify-center shrink-0"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-stamp-ink" />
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
                                  className="min-w-[36px] min-h-[36px] rounded text-stamp-ink hover:bg-stamp-soft inline-flex items-center justify-center shrink-0 disabled:opacity-50"
                                >
                                  <Link2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px] text-ink-muted">
                                {inst.contact_person && (
                                  <span className="text-ink font-medium">{inst.contact_person}</span>
                                )}
                                {(inst.contact_whatsapp || inst.contact_phone) && (
                                  <a
                                    href={`https://wa.me/${String(inst.contact_whatsapp || inst.contact_phone).replace(/\D/g, "")}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-stamp-ink hover:underline inline-flex items-center gap-0.5"
                                    title="Message contact on WhatsApp"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    {inst.contact_whatsapp || inst.contact_phone}
                                  </a>
                                )}
                                {!inst.contact_whatsapp && !inst.contact_phone && (
                                  <span className="text-ink-subtle tnum">
                                    Since {formatDate(inst.created_at)}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-4 min-w-[220px] align-middle">
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="capitalize font-medium text-ink">
                                  {inst.plan_tier || "starter"}
                                  {inst.msg_limit_override !== null &&
                                    inst.msg_limit_override !== undefined && (
                                      <span className="text-ochre-ink font-normal ml-1 text-[11px]">
                                        (Custom)
                                      </span>
                                    )}
                                </span>
                                <span className="font-mono text-[11px] text-ink-muted tnum">
                                  {used.toLocaleString("en-IN")} /{" "}
                                  {effectiveLimit === 0 ? "0 (Paused)" : effectiveLimit.toLocaleString("en-IN")}
                                </span>
                              </div>
                              {effectiveLimit > 0 ? (
                                <div className="w-full bg-well rounded-full h-1.5 overflow-hidden border border-rule">
                                  <div
                                    className={`h-full w-full origin-left transition-transform duration-150 ${barColor}`}
                                    style={{
                                      transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                                    }}
                                  />
                                </div>
                              ) : (
                                <div className="text-[11px] text-terracotta-ink font-medium">
                                  Outbound paused (limit 0)
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-ink-muted tnum">
                                <span>
                                  Leftover: <strong className="text-ink">{leftover.toLocaleString("en-IN")}</strong>
                                  {inst.current_period_end
                                    ? ` · Renews ${formatDate(inst.current_period_end)}`
                                    : ""}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded font-medium border ${
                                    inst.billing_status === "stopped" || inst.billing_status === "paused"
                                      ? "bg-terracotta-soft text-terracotta-ink border-terracotta/20"
                                      : inst.auto_renew === false
                                      ? "bg-ochre-soft text-ochre-ink border-ochre/20"
                                      : "bg-stamp-soft text-stamp-ink border-stamp/20"
                                  }`}
                                >
                                  {inst.billing_status === "stopped"
                                    ? "Stopped"
                                    : inst.billing_status === "paused"
                                    ? "Paused"
                                    : inst.auto_renew === false
                                    ? "Manual"
                                    : "Auto-Renew"}
                                </span>
                              </div>
                            </td>

                            <td className="py-2.5 px-4 align-middle">
                              <button
                                type="button"
                                onClick={() => openProviderModal(inst)}
                                title="Configure Gupshup / Meta WhatsApp Gateway"
                                className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded text-[11px] font-medium border ${
                                  hasWhatsApp
                                    ? "bg-stamp-soft text-stamp-ink border-stamp/20 hover:border-stamp/40"
                                    : "bg-ochre-soft text-ochre-ink border-ochre/20 hover:border-ochre/40"
                                }`}
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>{activeProviderLabel}</span>
                              </button>
                              <div className="text-[11px] font-mono text-ink-subtle mt-0.5 truncate max-w-[120px]">
                                {senderMode === "shared"
                                  ? "shared number"
                                  : inst.gupshup_app_name || inst.phone_number_id || "not set"}
                              </div>
                            </td>

                            <td className="py-2.5 px-4 text-center align-middle">
                              <div className="inline-flex flex-col items-center gap-1">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide border ${
                                    inst.is_active
                                      ? "bg-stamp-soft text-stamp-ink border-stamp/20"
                                      : "bg-terracotta-soft text-terracotta-ink border-terracotta/20"
                                  }`}
                                >
                                  {inst.is_active ? "Active" : "Suspended"}
                                </span>
                                {inst.isDormant && inst.is_active && (
                                  <span className="inline-block px-1.5 py-0.2 rounded text-[11px] font-medium bg-ochre-soft text-ochre-ink border border-ochre/20">
                                    Dormant
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-4 text-right align-middle whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openQuotaModal(inst)}
                                  className="px-2.5 min-h-[44px] bg-paper hover:bg-well text-ink border border-rule-strong text-xs font-medium rounded-md inline-flex items-center gap-1"
                                  title="Adjust limit, cycle dates, auto-renewal"
                                >
                                  <Sliders className="w-3 h-3 text-ink-muted" />
                                  <span>Plan</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openContactModal(inst)}
                                  className="px-2.5 min-h-[44px] bg-paper hover:bg-well text-ink border border-rule-strong text-xs font-medium rounded-md inline-flex items-center gap-1"
                                  title="Institute contact email, WhatsApp & notes"
                                >
                                  <Phone className="w-3 h-3 text-ink-muted" />
                                  <span>Contact</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(inst)}
                                  className="px-2.5 min-h-[44px] bg-paper hover:bg-well text-stamp-ink border border-rule-strong text-xs font-medium rounded-md inline-flex items-center gap-1"
                                  title="Record subscription payment"
                                >
                                  <IndianRupee className="w-3 h-3" />
                                  <span>Pay</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSuspendModalInst(inst)}
                                  className={`px-2.5 min-h-[44px] text-xs font-medium rounded-md border ${
                                    inst.is_active
                                      ? "bg-terracotta-soft/60 hover:bg-terracotta-soft text-terracotta-ink border-terracotta/20"
                                      : "bg-stamp-soft hover:bg-stamp-soft/80 text-stamp-ink border-stamp/20"
                                  }`}
                                >
                                  {inst.is_active ? "Suspend" : "Activate"}
                                </button>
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

            {/* Narrow Viewport Stacked Card Fallback (390px) */}
            <div className="md:hidden space-y-2.5">
              {filteredInstitutes.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-ink-muted">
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
                  const hasWhatsApp = hasGupshup || hasMeta;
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
                      ? "bg-terracotta"
                      : usagePct >= 80
                      ? "bg-ochre"
                      : "bg-stamp";

                  return (
                    <div
                      key={inst.id}
                      className={`bg-sheet border border-rule border-l-[3px] rounded-xl p-4 space-y-3 ${
                        inst.is_active ? "border-l-stamp" : "border-l-terracotta"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-ink text-sm truncate">{inst.name}</div>
                          <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                            {inst.slug} · {batchCount}b · {studentCount}s
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                            inst.is_active
                              ? "bg-stamp-soft text-stamp-ink border-stamp/20"
                              : "bg-terracotta-soft text-terracotta-ink border-terracotta/20"
                          }`}
                        >
                          {inst.is_active ? "Active" : "Suspended"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs bg-paper border border-rule rounded-md px-2.5 py-2">
                        <span className="font-mono text-ink truncate">
                          {adminProfile?.email || "Unassigned"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyLoginLink(inst)}
                          className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-stamp-ink shrink-0 inline-flex items-center justify-center gap-1"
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
                          <span className="capitalize font-medium text-ink">
                            {inst.plan_tier || "starter"} tier
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted tnum">
                            {used.toLocaleString("en-IN")} /{" "}
                            {effectiveLimit === 0 ? "0 (Paused)" : effectiveLimit.toLocaleString("en-IN")}
                          </span>
                        </div>
                        {effectiveLimit > 0 && (
                          <div className="w-full bg-well rounded-full h-1.5 overflow-hidden border border-rule">
                            <div
                              className={`h-full w-full origin-left ${barColor}`}
                              style={{
                                transform: `scaleX(${Math.max(0, Math.min(1, usagePct / 100))})`,
                              }}
                            />
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[11px] text-ink-muted mt-1 tnum">
                          <span>
                            Leftover: <strong className="text-ink">{leftover.toLocaleString("en-IN")}</strong>
                            {inst.current_period_end
                              ? ` · Renews ${formatDate(inst.current_period_end)}`
                              : ""}
                          </span>
                          <span>
                            {inst.billing_status === "stopped"
                              ? "Stopped"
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
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-paper border border-rule-strong text-ink inline-flex items-center justify-center gap-1"
                        >
                          <Sliders className="w-3 h-3" />
                          <span>Plan &amp; Cycle</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openContactModal(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-paper border border-rule-strong text-ink inline-flex items-center justify-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Contact</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openPaymentModal(inst)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-stamp-soft text-stamp-ink border border-stamp/20 inline-flex items-center justify-center gap-1"
                        >
                          <IndianRupee className="w-3 h-3" />
                          <span>Pay</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openProviderModal(inst)}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                            hasWhatsApp
                              ? "bg-stamp-soft text-stamp-ink border-stamp/20"
                              : "bg-ochre-soft text-ochre-ink border-ochre/20"
                          }`}
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>{hasGupshup ? "Gupshup" : hasMeta ? "Meta" : "Creds"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateInviteLink(inst, false)}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-paper border border-rule-strong text-stamp-ink inline-flex items-center justify-center gap-1"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Setup Link</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSuspendModalInst(inst)}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border ${
                            inst.is_active
                              ? "bg-terracotta-soft/70 text-terracotta-ink border-terracotta/20"
                              : "bg-stamp-soft text-stamp-ink border-stamp/20"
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
        {/* TAB 2: PAYMENTS & SUBSCRIPTION BILLING LEDGER                 */}
        {/* ============================================================ */}
        {activeTab === "payments" && (
          <section
            id="admin-tabpanel-payments"
            role="tabpanel"
            aria-labelledby="admin-tab-payments"
            className="space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Subscription Payments &amp; Receipts
                </h2>
                <p className="text-xs text-ink-muted">
                  Record UPI, bank transfer, cash, or Razorpay payments and renew monthly billing cycles
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter payments by institute"
                  value={paymentInstituteFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentInstituteFilter(val);
                    fetchPayments(val);
                  }}
                  className="bg-sheet border border-rule-strong rounded-lg px-3 min-h-[44px] text-base sm:text-xs text-ink focus:outline-none focus:border-stamp"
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
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] btn-solid rounded-lg text-xs font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Payment</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 panel">
                <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                  Collected This Month
                </div>
                <div className="text-2xl font-semibold text-stamp-ink tnum mt-1">
                  {formatCurrency(paymentSummary.monthCollectedPaise)}
                </div>
              </div>
              <div className="p-4 panel">
                <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                  Total Collected (Ledger)
                </div>
                <div className="text-2xl font-semibold text-ink tnum mt-1">
                  {formatCurrency(paymentSummary.totalCollectedPaise)}
                </div>
              </div>
              <div className="p-4 panel">
                <div className="text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                  Pending Entries
                </div>
                <div className="text-2xl font-semibold text-ochre-ink tnum mt-1">
                  {paymentSummary.pendingCount || 0}
                </div>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-well border-b border-rule text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Institute</th>
                      <th className="py-2.5 px-4">Plan &amp; Cycle</th>
                      <th className="py-2.5 px-4">Method &amp; Ref</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule text-xs">
                    {loadingPayments && payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-ink-muted">
                          Loading payment ledger...
                        </td>
                      </tr>
                    ) : payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-ink-muted">
                          No payment records yet. Click &quot;Record Payment&quot; to log one.
                        </td>
                      </tr>
                    ) : (
                      payments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-paper/80">
                          <td className="py-2.5 px-4 font-mono text-[11px] text-ink-muted tnum whitespace-nowrap">
                            {formatDate(pay.created_at)}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-ink">
                              {pay.institute?.name || instituteNameById[pay.institute_id] || "-"}
                            </div>
                            {pay.notes && (
                              <div className="text-[11px] text-ink-muted truncate max-w-[220px]">
                                {pay.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="capitalize font-medium text-ink">{pay.plan_tier}</div>
                            <div className="text-[11px] text-ink-muted tnum">
                              {pay.billing_period_start
                                ? `${formatDate(pay.billing_period_start)} → ${formatDate(pay.billing_period_end)}`
                                : `${formatDate(pay.valid_from)} → ${formatDate(pay.valid_until)}`}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="uppercase font-mono text-[11px] text-ink">
                              {pay.payment_method || "razorpay"}
                            </div>
                            <div className="font-mono text-[11px] text-ink-subtle truncate max-w-[160px]">
                              {pay.reference_no || pay.razorpay_payment_id || "-"}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-ink tnum">
                            {formatCurrency(pay.amount_paise, pay.currency || "INR")}
                          </td>
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${
                                  pay.status === "paid"
                                    ? "bg-stamp-soft text-stamp-ink border-stamp/20"
                                    : pay.status === "pending"
                                    ? "bg-ochre-soft text-ochre-ink border-ochre/20"
                                    : "bg-terracotta-soft text-terracotta-ink border-terracotta/20"
                                }`}
                              >
                                {pay.status}
                              </span>
                              {pay.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdatePaymentStatus(pay, "paid")}
                                  className="px-2 py-1 text-[11px] font-medium rounded border border-stamp/30 bg-stamp-soft text-stamp-ink hover:bg-stamp hover:text-white"
                                >
                                  Mark Paid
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
            role="tabpanel"
            aria-labelledby="admin-tab-alerts"
            className="space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Gupshup Delivery, Failure &amp; Low-Quota Alerts
                </h2>
                <p className="text-xs text-ink-muted">
                  Real-time API failures, rejected deliveries, 80%/100% usage warnings, and client allowance requests
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchAlerts}
                  disabled={loadingAlerts}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-lg text-xs font-medium text-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAlerts ? "animate-spin" : ""}`} />
                  <span>Reload</span>
                </button>
                {alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleResolveAlert(null, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] btn-solid rounded-lg text-xs font-medium"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Resolve All</span>
                  </button>
                )}
              </div>
            </div>

            {alerts.length === 0 ? (
              <div className="panel p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-stamp-ink mx-auto" />
                <div className="text-sm font-medium text-ink">No Open Delivery or Quota Alerts</div>
                <p className="text-xs text-ink-muted">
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
                        ? "border-l-terracotta bg-terracotta-soft/20"
                        : al.severity === "info"
                        ? "border-l-stamp bg-stamp-soft/20"
                        : "border-l-ochre bg-ochre-soft/20"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-mono uppercase font-semibold border ${
                            al.severity === "critical"
                              ? "bg-terracotta-soft text-terracotta-ink border-terracotta/25"
                              : al.severity === "info"
                              ? "bg-stamp-soft text-stamp-ink border-stamp/25"
                              : "bg-ochre-soft text-ochre-ink border-ochre/25"
                          }`}
                        >
                          {al.alert_type}
                        </span>
                        <span className="font-medium text-xs text-ink">
                          {al.institute?.name || instituteNameById[al.institute_id] || "Platform"}
                        </span>
                        <span className="text-[11px] font-mono text-ink-subtle tnum">
                          {formatTimestamp(al.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-ink leading-relaxed">{al.message}</p>
                      {(al.recipient_phone || al.template_name || al.error_code) && (
                        <div className="text-[11px] font-mono text-ink-muted flex flex-wrap gap-3">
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
                            className="px-3 min-h-[40px] bg-paper hover:bg-well border border-rule-strong rounded-md text-xs font-medium text-stamp-ink"
                          >
                            Adjust Limit
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(al.id, false)}
                        className="px-3 min-h-[40px] bg-paper hover:bg-well border border-rule-strong rounded-md text-xs font-medium text-ink"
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
            role="tabpanel"
            aria-labelledby="admin-tab-analytics"
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Subscription &amp; Activity Breakdown
                </h2>
                <p className="text-xs text-ink-muted">
                  Live metrics from <span className="font-mono">/api/admin/analytics</span>
                </p>
              </div>
              <button
                type="button"
                onClick={fetchAnalytics}
                disabled={loadingAnalytics}
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-lg text-xs font-medium text-ink"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? "animate-spin" : ""}`} />
                <span>Reload</span>
              </button>
            </div>

            {loadingAnalytics && !analytics ? (
              <div className="panel p-8 text-center text-xs text-ink-muted">
                Loading analytics ledger...
              </div>
            ) : analytics ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Plan Tier Distribution */}
                <div className="panel p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-rule pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-ink">Active Plan Distribution</h3>
                      <p className="text-xs text-ink-muted">
                        Monthly run-rate: <span className="font-mono font-semibold text-ink tnum">₹{(analytics.mrrINR || 0).toLocaleString("en-IN")}</span>
                      </p>
                    </div>
                    <span className="text-xs font-mono text-ink-muted tnum">
                      {analytics.activeInstitutes || 0} active
                    </span>
                  </div>

                  <div className="space-y-3">
                    {Object.entries(analytics.planCounts || {}).map(([tier, count]) => {
                      const totalActive = Math.max(1, analytics.activeInstitutes || 1);
                      const pct = Math.round((count / totalActive) * 100);
                      const tierPrice = PLANS[tier]?.price_inr || 0;
                      return (
                        <div key={tier} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="capitalize font-medium text-ink">
                              {tier}
                              {tierPrice > 0 && (
                                <span className="text-ink-muted font-normal ml-1.5 tnum">
                                  (₹{tierPrice.toLocaleString("en-IN")}/mo)
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-ink-muted tnum">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full bg-well border border-rule rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full w-full origin-left bg-stamp transition-transform duration-150"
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
                  <div className="flex items-center justify-between border-b border-rule pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-ink">Zero-Dispatch Watchlist</h3>
                      <p className="text-xs text-ink-muted">
                        Active institutes with 0 WhatsApp messages sent this month
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-ochre-soft text-ochre-ink border border-ochre/20 text-xs font-mono tnum">
                      {analytics.dormantCount || 0} flagged
                    </span>
                  </div>

                  {!analytics.dormantInstitutes || analytics.dormantInstitutes.length === 0 ? (
                    <div className="py-6 text-center text-xs text-stamp-ink font-medium">
                      Every active institute has sent dispatches this month.
                    </div>
                  ) : (
                    <div className="divide-y divide-rule">
                      {analytics.dormantInstitutes.map((inst) => (
                        <div
                          key={inst.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink truncate">{inst.name}</div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {inst.slug} · {inst.tier || "starter"}
                            </div>
                          </div>
                          <span className="text-[11px] text-ink-subtle font-mono tnum shrink-0">
                            Joined {formatDate(inst.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Per-Institute Revenue vs Gupshup Cost & Net Margin */}
                <div className="panel p-5 space-y-4 lg:col-span-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rule pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-ink">
                        Institute Economics: Revenue vs. Est. Gupshup Cost
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Monthly collected subscription revenue minus estimated WhatsApp template spend
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono tnum">
                      <span>
                        Rev:{" "}
                        <strong className="text-ink">
                          {formatCurrency(analytics.totalRevenueThisMonthPaise || 0)}
                        </strong>
                      </span>
                      <span>
                        Est. Cost:{" "}
                        <strong className="text-terracotta-ink">
                          {formatCurrency(analytics.totalCostPaise || 0)}
                        </strong>
                      </span>
                      <span>
                        Net Margin:{" "}
                        <strong className="text-stamp-ink">
                          {formatCurrency(analytics.netMarginPaise || 0)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-well border-b border-rule text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                        <tr>
                          <th className="py-2 px-3">Institute</th>
                          <th className="py-2 px-3">Plan &amp; Gateway</th>
                          <th className="py-2 px-3 text-right">Used / Limit (Leftover)</th>
                          <th className="py-2 px-3 text-right">Revenue (Mo)</th>
                          <th className="py-2 px-3 text-right">Est. Cost</th>
                          <th className="py-2 px-3 text-right">Net Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {(analytics.perInstituteEconomics || []).map((row) => (
                          <tr key={row.id} className="hover:bg-paper/80">
                            <td className="py-2 px-3 font-medium text-ink">{row.name}</td>
                            <td className="py-2 px-3 capitalize text-ink-muted">
                              {row.plan_tier} · {row.provider}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tnum text-ink-muted">
                              {row.used.toLocaleString("en-IN")} / {row.limit.toLocaleString("en-IN")}{" "}
                              <span className="text-ink">({row.remaining.toLocaleString("en-IN")} left)</span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tnum text-ink">
                              {formatCurrency(row.revenueThisMonthPaise)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tnum text-terracotta-ink">
                              {formatCurrency(row.estimatedCostPaise)}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-semibold tnum ${
                                row.netMarginPaise >= 0 ? "text-stamp-ink" : "text-terracotta-ink"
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
                  <div className="flex items-center justify-between border-b border-rule pb-3">
                    <h3 className="text-sm font-medium text-ink">Recent Platform Events</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("audit")}
                      className="min-h-[44px] px-2 text-xs font-medium text-stamp-ink hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Full Audit Log</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!analytics.recentAuditEvents || analytics.recentAuditEvents.length === 0 ? (
                    <div className="py-4 text-xs text-ink-muted">
                      No recent audit events logged yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-rule">
                      {analytics.recentAuditEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-well border border-rule text-ink shrink-0">
                              {ev.action}
                            </span>
                            <span className="text-ink truncate">
                              {ev.entity_name || ev.entity_type || "System event"}
                            </span>
                            <span className="text-ink-muted font-mono text-[11px] truncate">
                              by {ev.actor_email}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-ink-subtle tnum shrink-0">
                            {formatTimestamp(ev.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="panel p-6 text-xs text-ink-muted">
                Analytics data unavailable.
              </div>
            )}
          </section>
        )}

        {/* ============================================================ */}
        {/* TAB 3: DEMO REQUESTS QUEUE                                   */}
        {/* ============================================================ */}
        {activeTab === "demos" && (
          <section
            id="admin-tabpanel-demos"
            role="tabpanel"
            aria-labelledby="admin-tab-demos"
            className="space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">Walkthrough &amp; Demo Queue</h2>
                <p className="text-xs text-ink-muted">
                  Inbound leads from the landing page walkthrough form and manual operator intake.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchDemoRequests}
                  disabled={loadingDemos}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-lg text-xs font-medium text-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDemos ? "animate-spin" : ""}`} />
                  <span>Reload</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDemoForm(EMPTY_DEMO_FORM);
                    setShowLogDemoModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] btn-solid rounded-lg text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Demo Lead</span>
                </button>
              </div>
            </div>

            {demoWarning && (
              <div className="p-3 bg-ochre-soft border border-ochre/25 rounded-lg text-xs text-ochre-ink flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Demo queue notice: {demoWarning}</span>
              </div>
            )}

            <div className="panel overflow-hidden">
              {loadingDemos && demoRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-ink-muted">Loading demo requests...</div>
              ) : demoRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-ink-muted">
                  No walkthrough requests found yet. Use &quot;Log Demo Lead&quot; or wait for inbound requests from the landing page.
                </div>
              ) : (
                <div className="divide-y divide-rule">
                  {demoRequests.map((lead) => {
                    const meta = DEMO_STATUS_META[lead.status] || DEMO_STATUS_META.new;
                    return (
                      <div
                        key={lead.id}
                        className={`p-4 border-l-[3px] ${meta.accent} flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-paper/60`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm text-ink">
                              {lead.institute_name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            {lead.student_count_estimate && (
                              <span className="px-2 py-0.5 rounded-md bg-well border border-rule text-[11px] font-mono text-ink-muted tnum">
                                {lead.student_count_estimate} students
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                            <span className="font-medium text-ink">{lead.contact_name}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(lead.contact_phone, "phone")}
                              className="min-h-[44px] inline-flex items-center gap-1 font-mono hover:text-ink"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{lead.contact_phone}</span>
                            </button>
                            {lead.contact_email && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(lead.contact_email, "email")}
                                className="min-h-[44px] inline-flex items-center gap-1 font-mono hover:text-ink"
                              >
                                <Mail className="w-3 h-3" />
                                <span>{lead.contact_email}</span>
                              </button>
                            )}
                            <span className="font-mono text-[11px] text-ink-subtle tnum">
                              {formatTimestamp(lead.created_at)}
                            </span>
                          </div>

                          {lead.notes && (
                            <p className="text-xs text-ink-muted bg-paper border border-rule rounded px-2.5 py-1.5 mt-1">
                              {lead.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Status for ${lead.institute_name}`}
                            value={lead.status || "new"}
                            onChange={(e) => handleUpdateDemoStatus(lead, e.target.value)}
                            className="bg-paper border border-rule-strong rounded-lg px-2.5 min-h-[44px] text-xs font-medium text-ink focus:outline-none focus:border-stamp"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="converted">Converted</option>
                            <option value="archived">Archived</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleConvertDemoToOnboard(lead)}
                            className="px-3 min-h-[44px] bg-stamp-soft hover:bg-stamp hover:text-white text-stamp-ink border border-stamp/25 rounded-md text-xs font-medium"
                          >
                            Provision Tenant
                          </button>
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
            role="tabpanel"
            aria-labelledby="admin-tab-audit"
            className="space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">Platform Audit Trail</h2>
                <p className="text-xs text-ink-muted">
                  Recent administrative actions recorded via <span className="font-mono">/api/admin/audit</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter audit logs by institute"
                  value={auditInstituteFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAuditInstituteFilter(val);
                    fetchAuditLogs(val);
                  }}
                  className="bg-sheet border border-rule-strong rounded-lg px-3 min-h-[44px] text-base sm:text-xs text-ink focus:outline-none focus:border-stamp"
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
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-lg text-xs font-medium text-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? "animate-spin" : ""}`} />
                  <span>Reload</span>
                </button>
              </div>
            </div>

            {auditWarning && (
              <div className="p-3 bg-ochre-soft border border-ochre/25 rounded-lg text-xs text-ochre-ink flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Audit log notice: {auditWarning}</span>
              </div>
            )}

            <div className="panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-well border-b border-rule text-[11px] uppercase tracking-wider font-medium text-ink-muted">
                    <tr>
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Entity</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Institute</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule text-xs">
                    {loadingAudit && auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-ink-muted">
                          Loading audit records...
                        </td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-ink-muted">
                          No audit log entries found for this filter.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-paper/80 min-h-[40px]">
                          <td className="py-2.5 px-4 font-mono text-[11px] text-ink-muted tnum whitespace-nowrap">
                            {formatTimestamp(log.created_at)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-well border border-rule font-mono text-[11px] text-ink">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-ink">
                              {log.entity_name || log.entity_type || "-"}
                            </div>
                            {log.entity_id && (
                              <div className="font-mono text-[11px] text-ink-subtle">
                                {log.entity_id}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-ink-muted">
                            {log.actor_email || "-"}
                          </td>
                          <td className="py-2.5 px-4 text-ink-muted">
                            {log.institute_id
                              ? instituteNameById[log.institute_id] || (
                                  <span className="font-mono text-[11px]">{log.institute_id}</span>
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
      </main>

      {/* --- MODAL: EDIT PLAN, LIMIT & CUSTOM MONTHLY BILLING CYCLE --- */}
      {showQuotaModal && selectedInstForQuota && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quota-modal-title"
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="panel-strong w-full max-w-lg p-6 space-y-4 my-8 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="quota-modal-title" className="font-serif font-medium text-lg text-ink">
                  Plan, Message Limit &amp; Monthly Cycle
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">{selectedInstForQuota.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowQuotaModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => handleSaveQuota(e, null)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Plan Tier</label>
                  <select
                    value={quotaForm.plan_tier}
                    onChange={(e) => setQuotaForm({ ...quotaForm, plan_tier: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="starter">Starter (500/mo)</option>
                    <option value="growth">Growth (2,000/mo)</option>
                    <option value="pro">Pro (5,000/mo)</option>
                    <option value="enterprise">Enterprise (15,000/mo)</option>
                    <option value="custom">Custom Deal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Custom Message Limit (Any Plan)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Blank = plan default"
                    value={quotaForm.msg_limit_override}
                    onChange={(e) =>
                      setQuotaForm({ ...quotaForm, msg_limit_override: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
              </div>
              <p className="text-[11px] text-ink-muted -mt-2">
                Overrides plan limit regardless of tier (e.g. set 1,200 on Starter or 0 to pause).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-rule">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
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
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                    />
                    <button
                      type="button"
                      onClick={() => setQuotaForm({ ...quotaForm, messages_sent_this_month: "0" })}
                      className="px-3 min-h-[42px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong shrink-0"
                      title="Reset counter to 0"
                    >
                      Zero
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Subscription Status
                  </label>
                  <select
                    value={quotaForm.billing_status}
                    onChange={(e) => setQuotaForm({ ...quotaForm, billing_status: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="active">Active (Sending Allowed)</option>
                    <option value="trial">Trial</option>
                    <option value="paused">Paused (Blocked)</option>
                    <option value="stopped">Stopped (Manually Ended)</option>
                  </select>
                </div>
              </div>

              <div className="pt-1 border-t border-rule">
                <label htmlFor="quota-trial-end" className="block text-xs font-medium text-ink mb-1">
                  Trial ends on (optional)
                </label>
                <input
                  id="quota-trial-end"
                  type="date"
                  value={quotaForm.trial_ends_at}
                  onChange={(e) => setQuotaForm({ ...quotaForm, trial_ends_at: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                />
                <p className="text-[11px] text-ink-muted mt-1">
                  Trials are manual. Leave blank for no trial; after this date roster writes and
                  WhatsApp alerts pause until the plan is upgraded.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Cycle Start Date
                  </label>
                  <input
                    type="date"
                    value={quotaForm.current_period_start}
                    onChange={(e) =>
                      setQuotaForm({ ...quotaForm, current_period_start: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Next Monthly Renewal Date
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={quotaForm.current_period_end}
                      onChange={(e) =>
                        setQuotaForm({ ...quotaForm, current_period_end: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const base = quotaForm.current_period_end || quotaForm.current_period_start;
                        const next = advanceBillingMonth(base);
                        if (next) setQuotaForm({ ...quotaForm, current_period_end: next });
                      }}
                      className="px-2.5 min-h-[42px] bg-well hover:bg-rule text-ink rounded-lg text-[11px] font-medium border border-rule-strong shrink-0"
                      title="Extend renewal date by 1 month"
                    >
                      +1 Mo
                    </button>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-well border border-rule cursor-pointer">
                <input
                  type="checkbox"
                  checked={quotaForm.auto_renew}
                  onChange={(e) => setQuotaForm({ ...quotaForm, auto_renew: e.target.checked })}
                  className="w-4 h-4 rounded border-rule-strong text-stamp"
                />
                <span className="text-xs text-ink">
                  <strong className="font-semibold">Continue month-wise automatically</strong> until I
                  manually stop this subscription
                </span>
              </label>

              {(() => {
                const previewLimit =
                  quotaForm.msg_limit_override !== "" && !isNaN(Number(quotaForm.msg_limit_override))
                    ? Math.max(0, parseInt(quotaForm.msg_limit_override, 10))
                    : PLANS[quotaForm.plan_tier]?.quota ?? 500;
                const previewUsed = Math.max(
                  0,
                  parseInt(quotaForm.messages_sent_this_month || "0", 10) || 0
                );
                const previewLeftover = Math.max(0, previewLimit - previewUsed);
                const previewPct =
                  previewLimit > 0 ? Math.min(100, Math.round((previewUsed / previewLimit) * 100)) : 100;

                return (
                  <div className="p-3 rounded-lg bg-stamp-soft/50 border border-stamp/20 text-xs flex flex-wrap items-center justify-between gap-2 font-mono tnum">
                    <span>
                      New Limit: <strong className="text-ink">{previewLimit.toLocaleString("en-IN")}</strong>
                    </span>
                    <span>
                      Used: <strong className="text-ink">{previewUsed.toLocaleString("en-IN")}</strong> ({previewPct}%)
                    </span>
                    <span className="text-stamp-ink font-semibold">
                      Leftover: {previewLeftover.toLocaleString("en-IN")} msgs
                    </span>
                  </div>
                );
              })()}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-rule">
                <button
                  type="button"
                  disabled={savingQuota}
                  onClick={() => handleSaveQuota(null, "renew_now")}
                  className="px-3 min-h-[42px] bg-stamp-soft hover:bg-stamp hover:text-white text-stamp-ink border border-stamp/25 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Renew +1 Month &amp; Reset</span>
                </button>

                {quotaForm.billing_status === "stopped" ? (
                  <button
                    type="button"
                    disabled={savingQuota}
                    onClick={() => handleSaveQuota(null, "resume_subscription")}
                    className="px-3 min-h-[42px] bg-stamp-soft text-stamp-ink border border-stamp/25 rounded-lg text-xs font-medium"
                  >
                    Resume Subscription
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingQuota}
                    onClick={() => handleSaveQuota(null, "stop_subscription")}
                    className="px-3 min-h-[42px] bg-terracotta-soft hover:bg-terracotta hover:text-white text-terracotta-ink border border-terracotta/25 rounded-lg text-xs font-medium"
                  >
                    Stop Subscription
                  </button>
                )}

                <div className="flex-1 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuotaModal(false)}
                    className="px-4 min-h-[42px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingQuota}
                    className="px-5 min-h-[42px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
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
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="panel-strong w-full max-w-md p-6 space-y-4 my-8 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="contact-modal-title" className="font-serif font-medium text-lg text-ink">
                  Institute Contact Details
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">{contactModalInst.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setContactModalInst(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Owner / Contact Person
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Sharma"
                  value={contactForm.contact_person}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, contact_person: e.target.value })
                  }
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Contact / Billing Email
                </label>
                <input
                  type="email"
                  placeholder="owner@academy.in"
                  value={contactForm.contact_email}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, contact_email: e.target.value })
                  }
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Owner WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={contactForm.contact_whatsapp}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, contact_whatsapp: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Office / Call Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={contactForm.contact_phone}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, contact_phone: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">Address / City</label>
                <input
                  type="text"
                  placeholder="Pune, Maharashtra"
                  value={contactForm.address}
                  onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Operator Notes (Private)
                </label>
                <textarea
                  rows={2}
                  placeholder="Custom rate, Gupshup app name, billing notes..."
                  value={contactForm.operator_notes}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, operator_notes: e.target.value })
                  }
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setContactModalInst(null)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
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
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="panel-strong w-full max-w-lg p-6 space-y-4 my-8 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3
                  id="record-payment-modal-title"
                  className="font-serif font-medium text-lg text-ink"
                >
                  Record Subscription Payment
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Log UPI / Bank / Cash / Razorpay payment and optionally extend the institute cycle
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowPaymentModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Institute</label>
                <select
                  required
                  value={paymentForm.institute_id}
                  onChange={(e) => {
                    const inst = institutes.find((i) => i.id === e.target.value);
                    const tier = inst?.plan_tier || paymentForm.plan_tier;
                    setPaymentForm({
                      ...paymentForm,
                      institute_id: e.target.value,
                      plan_tier: tier,
                      amount_inr: String(PLANS[tier]?.price_inr ?? paymentForm.amount_inr),
                    });
                  }}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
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
                  <label className="block text-xs font-medium text-ink mb-1">Plan Tier</label>
                  <select
                    value={paymentForm.plan_tier}
                    onChange={(e) => {
                      const tier = e.target.value;
                      setPaymentForm({
                        ...paymentForm,
                        plan_tier: tier,
                        amount_inr:
                          PLANS[tier]?.price_inr !== undefined
                            ? String(PLANS[tier].price_inr)
                            : paymentForm.amount_inr,
                      });
                    }}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="starter">Starter</option>
                    <option value="growth">Growth</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={paymentForm.amount_inr}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount_inr: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Status</label>
                  <select
                    value={paymentForm.status}
                    onChange={(e) => setPaymentForm({ ...paymentForm, status: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Payment Method</label>
                  <select
                    value={paymentForm.payment_method}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, payment_method: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="upi">UPI / GPay / PhonePe</option>
                    <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="razorpay">Razorpay</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    UTR / Transaction Ref
                  </label>
                  <input
                    type="text"
                    placeholder="UPI ref or receipt #"
                    value={paymentForm.reference_no}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Period Start</label>
                  <input
                    type="date"
                    value={paymentForm.billing_period_start}
                    onChange={(e) => {
                      const s = e.target.value;
                      setPaymentForm({
                        ...paymentForm,
                        billing_period_start: s,
                        billing_period_end: advanceBillingMonth(s) || paymentForm.billing_period_end,
                      });
                    }}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Period End</label>
                  <input
                    type="date"
                    value={paymentForm.billing_period_end}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, billing_period_end: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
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
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
              </div>

              <div className="space-y-2 p-3 rounded-lg bg-well border border-rule text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentForm.renew_cycle}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, renew_cycle: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-rule-strong text-stamp"
                  />
                  <span>Activate / extend institute cycle to these dates</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentForm.reset_usage}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, reset_usage: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-rule-strong text-stamp"
                  />
                  <span>Reset monthly WhatsApp usage counter to 0</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentForm.auto_renew}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, auto_renew: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-rule-strong text-stamp"
                  />
                  <span>Keep auto-renewing every month until manually stopped</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional payment note..."
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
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
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="panel-strong w-full max-w-md p-6 space-y-4 my-8 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="meta-modal-title" className="font-serif font-medium text-lg text-ink">
                  WhatsApp Sender
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">{metaModalInst.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setMetaModalInst(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMetaCredentials} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  WhatsApp sending name
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={metaForm.whatsapp_sender_mode === "shared"}
                    onClick={() => setMetaForm({ ...metaForm, whatsapp_sender_mode: "shared" })}
                    className={`text-left px-3 py-2.5 min-h-[44px] rounded-lg border text-xs ${
                      metaForm.whatsapp_sender_mode === "shared"
                        ? "bg-stamp-soft text-stamp-ink border-stamp/40"
                        : "bg-paper text-ink border-rule-strong hover:border-stamp/40"
                    }`}
                  >
                    <span className="block font-medium">CoachingPulse (shared)</span>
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
                        ? "bg-ochre-soft text-ochre-ink border-ochre/40"
                        : "bg-paper text-ink border-rule-strong hover:border-ochre/40"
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
                  <label className="block text-xs font-medium text-ink mb-1">
                    Own number provider
                  </label>
                <select
                  value={metaForm.whatsapp_provider}
                  onChange={(e) =>
                    setMetaForm({ ...metaForm, whatsapp_provider: e.target.value })
                  }
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                >
                  <option value="gupshup">Gupshup App (Recommended)</option>
                  <option value="meta">Meta Cloud API (Direct)</option>
                </select>
              </div>

              {metaForm.whatsapp_provider === "gupshup" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Gupshup App Name
                      </label>
                      <input
                        type="text"
                        placeholder="classreach_apex"
                        value={metaForm.gupshup_app_name}
                        onChange={(e) =>
                          setMetaForm({ ...metaForm, gupshup_app_name: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Gupshup App ID (Opt)
                      </label>
                      <input
                        type="text"
                        placeholder="uuid-..."
                        value={metaForm.gupshup_app_id}
                        onChange={(e) =>
                          setMetaForm({ ...metaForm, gupshup_app_id: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Source WhatsApp Number (with 91)
                    </label>
                    <input
                      type="text"
                      placeholder="919876543210"
                      value={metaForm.gupshup_source_number}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, gupshup_source_number: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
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
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Meta Phone Number ID
                    </label>
                    <input
                      type="text"
                      placeholder="1092837465..."
                      value={metaForm.phone_number_id}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, phone_number_id: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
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
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </>
              )}
                </>
              ) : (
                <div className="p-3 rounded-lg bg-well border border-rule text-[11px] text-ink-muted">
                  Sends from the shared CoachingPulse number. Credentials live in the server
                  environment, so there is nothing to paste for this institute. Switch to
                  the Own name via Gupshup option whenever the school wants its own number.
                </div>
              )}

              <div className="p-3 rounded-lg bg-well border border-rule text-[11px] space-y-1">
                <div className="font-medium text-ink">Webhook URL (set inside Gupshup App Settings):</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-stamp-ink truncate">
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
                    className="px-2 py-1 rounded bg-paper border border-rule-strong text-ink font-medium shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMetaModalInst(null)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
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
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
        >
          <div className="panel-strong w-full max-w-md p-6 space-y-4 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="invite-result-title" className="font-serif font-medium text-lg text-ink">
                  Admin Setup Link Ready
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {inviteResultModal.instituteName} · {inviteResultModal.email}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setInviteResultModal(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-paper border border-rule rounded-lg font-mono text-[11px] break-all text-ink max-h-28 overflow-y-auto">
              {inviteResultModal.link}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCopyText(inviteResultModal.link, "Setup Link")}
                className="min-h-[44px] px-3 bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong inline-flex items-center justify-center gap-1.5"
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

      {/* --- MODAL: ONBOARD NEW INSTITUTE --- */}
      {showOnboardModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboard-modal-title"
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto modal-fade"
        >
          <div className="panel-strong w-full max-w-lg p-6 space-y-4 my-8 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="onboard-modal-title" className="font-serif font-medium text-lg text-ink">
                  Onboard Coaching Institute
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Automated tenant provisioning with isolated RLS partition and default batch
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowOnboardModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onboardError && (
              <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-lg text-xs text-terracotta-ink flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{onboardError}</span>
              </div>
            )}

            <form onSubmit={handleOnboard} className="space-y-4">
              <div className="space-y-3">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-stamp-ink">
                  Institute Details
                </h4>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Institute Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sankalp Science Academy"
                    value={onboardForm.name}
                    onChange={(e) => setOnboardForm({ ...onboardForm, name: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Plan Tier</label>
                    <select
                      value={onboardForm.plan_tier}
                      onChange={(e) => setOnboardForm({ ...onboardForm, plan_tier: e.target.value })}
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    >
                      <option value="starter">Starter (500 msgs)</option>
                      <option value="growth">Growth (2,000 msgs)</option>
                      <option value="pro">Pro (5,000 msgs)</option>
                      <option value="enterprise">Enterprise (15,000 msgs)</option>
                      <option value="custom">Custom Deal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Custom Limit (Optional)
                    </label>
                    <input
                      type="number"
                      placeholder="Blank for default"
                      value={onboardForm.msg_limit_override}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, msg_limit_override: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Owner / Contact Person
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Rajesh Sharma"
                      value={onboardForm.contact_person}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, contact_person: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Contact WhatsApp Number
                    </label>
                    <input
                      type="text"
                      placeholder="+91 9876543210"
                      value={onboardForm.contact_whatsapp}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, contact_whatsapp: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Contact Email (Optional)
                    </label>
                    <input
                      type="email"
                      placeholder="Defaults to admin email"
                      value={onboardForm.contact_email}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, contact_email: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Cycle Start → Renewal
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="date"
                        value={onboardForm.current_period_start}
                        onChange={(e) => {
                          const s = e.target.value;
                          setOnboardForm({
                            ...onboardForm,
                            current_period_start: s,
                            current_period_end: advanceBillingMonth(s) || onboardForm.current_period_end,
                          });
                        }}
                        className="w-full bg-paper border border-rule-strong rounded-lg px-2 py-2 text-xs min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                      <input
                        type="date"
                        value={onboardForm.current_period_end}
                        onChange={(e) =>
                          setOnboardForm({ ...onboardForm, current_period_end: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-2 py-2 text-xs min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Office Phone</label>
                    <input
                      type="text"
                      placeholder="+91 9876543210"
                      value={onboardForm.contact_phone}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, contact_phone: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Campus City / Address
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Pune, MH"
                      value={onboardForm.address}
                      onChange={(e) => setOnboardForm({ ...onboardForm, address: e.target.value })}
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Invoice Prefix</label>
                    <input
                      type="text"
                      placeholder="INV"
                      value={onboardForm.invoice_prefix}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, invoice_prefix: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono uppercase text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Receipt Prefix</label>
                    <input
                      type="text"
                      placeholder="REC"
                      value={onboardForm.receipt_prefix}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, receipt_prefix: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono uppercase text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-rule pt-3">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-stamp-ink">
                  Director Account Credentials
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Admin Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Rajesh Sharma"
                      value={onboardForm.admin_name}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, admin_name: e.target.value })
                      }
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Admin Email</label>
                    <input
                      type="email"
                      required
                      placeholder="director@institute.in"
                      value={onboardForm.email}
                      onChange={(e) => setOnboardForm({ ...onboardForm, email: e.target.value })}
                      className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Temporary Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Min. 6 characters"
                    value={onboardForm.password}
                    onChange={(e) => setOnboardForm({ ...onboardForm, password: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  />
                  <p className="text-[11px] text-ink-muted mt-1">
                    The director will be prompted to set a permanent password on first sign-in.
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-rule pt-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-[11px] font-mono uppercase tracking-wider text-ochre-ink">
                    WhatsApp Sender
                  </h4>
                  <span className="text-[11px] text-ink-subtle">Hidden from institute</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    WhatsApp sending name
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={onboardForm.whatsapp_sender_mode === "shared"}
                      onClick={() => setOnboardForm({ ...onboardForm, whatsapp_sender_mode: "shared" })}
                      className={`text-left px-3 py-2.5 min-h-[44px] rounded-lg border text-xs ${
                        onboardForm.whatsapp_sender_mode === "shared"
                          ? "bg-stamp-soft text-stamp-ink border-stamp/40"
                          : "bg-paper text-ink border-rule-strong hover:border-stamp/40"
                      }`}
                    >
                      <span className="block font-medium">CoachingPulse (shared)</span>
                      <span className="block text-[11px] mt-0.5 opacity-80">
                        One verified number, nothing to set up per institute
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={onboardForm.whatsapp_sender_mode === "custom"}
                      onClick={() => setOnboardForm({ ...onboardForm, whatsapp_sender_mode: "custom" })}
                      className={`text-left px-3 py-2.5 min-h-[44px] rounded-lg border text-xs ${
                        onboardForm.whatsapp_sender_mode === "custom"
                          ? "bg-ochre-soft text-ochre-ink border-ochre/40"
                          : "bg-paper text-ink border-rule-strong hover:border-ochre/40"
                      }`}
                    >
                      <span className="block font-medium">Own name via Gupshup</span>
                      <span className="block text-[11px] mt-0.5 opacity-80">
                        Own number and display name
                      </span>
                    </button>
                  </div>
                </div>

                {onboardForm.whatsapp_sender_mode === "custom" ? (
                  <>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Own number provider
                  </label>
                  <select
                    value={onboardForm.whatsapp_provider}
                    onChange={(e) =>
                      setOnboardForm({ ...onboardForm, whatsapp_provider: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="gupshup">Gupshup App (Dedicated per institute)</option>
                    <option value="meta">Meta Cloud API (Direct)</option>
                  </select>
                </div>

                {onboardForm.whatsapp_provider === "gupshup" ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Gupshup App Name
                        </label>
                        <input
                          type="text"
                          placeholder="classreach_apex"
                          value={onboardForm.gupshup_app_name}
                          onChange={(e) =>
                            setOnboardForm({ ...onboardForm, gupshup_app_name: e.target.value })
                          }
                          className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink mb-1">
                          Source WhatsApp Number
                        </label>
                        <input
                          type="text"
                          placeholder="919876543210"
                          value={onboardForm.gupshup_source_number}
                          onChange={(e) =>
                            setOnboardForm({
                              ...onboardForm,
                              gupshup_source_number: e.target.value,
                            })
                          }
                          className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Gupshup API Key
                      </label>
                      <input
                        type="password"
                        placeholder="sk_..."
                        value={onboardForm.gupshup_api_key}
                        onChange={(e) =>
                          setOnboardForm({ ...onboardForm, gupshup_api_key: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Permanent Meta Access Token
                      </label>
                      <input
                        type="password"
                        placeholder="EAAB..."
                        value={onboardForm.whatsapp_token}
                        onChange={(e) =>
                          setOnboardForm({ ...onboardForm, whatsapp_token: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">Phone Number ID</label>
                      <input
                        type="text"
                        placeholder="1092837465..."
                        value={onboardForm.phone_number_id}
                        onChange={(e) =>
                          setOnboardForm({ ...onboardForm, phone_number_id: e.target.value })
                        }
                        className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                  </>
                )}
                  </>
                ) : (
                  <div className="p-3 rounded-lg bg-well border border-rule text-[11px] text-ink-muted">
                    Sends from the shared CoachingPulse number using the server credentials
                    (META_WHATSAPP_TOKEN and META_PHONE_NUMBER_ID). Nothing to fill in here, and
                    the institute can be switched to its own number later.
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-3 border-t border-rule">
                <button
                  type="button"
                  onClick={() => setShowOnboardModal(false)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={onboarding}
                  className="flex-1 min-h-[44px] btn-solid rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {onboarding ? "Provisioning..." : "Provision Institute"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: LOG DEMO LEAD --- */}
      {showLogDemoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-demo-modal-title"
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
        >
          <div className="panel-strong w-full max-w-md p-6 space-y-4 shadow-sheet-lg">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="log-demo-modal-title" className="font-serif font-medium text-lg text-ink">
                  Log Walkthrough Lead
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Records an inbound lead via <span className="font-mono">/api/demo-requests</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowLogDemoModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-well"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDemoLead} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Institute Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vidya Coaching Centre"
                  value={demoForm.institute_name}
                  onChange={(e) => setDemoForm({ ...demoForm, institute_name: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Contact Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={demoForm.contact_name}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_name: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 9876543210"
                    value={demoForm.contact_phone}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_phone: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    placeholder="contact@institute.in"
                    value={demoForm.contact_email}
                    onChange={(e) => setDemoForm({ ...demoForm, contact_email: e.target.value })}
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Student Estimate</label>
                  <select
                    value={demoForm.student_count_estimate}
                    onChange={(e) =>
                      setDemoForm({ ...demoForm, student_count_estimate: e.target.value })
                    }
                    className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                  >
                    <option value="Under 50">Under 50</option>
                    <option value="50-200">50-200</option>
                    <option value="200-500">200-500</option>
                    <option value="500+">500+</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional walkthrough notes..."
                  value={demoForm.notes}
                  onChange={(e) => setDemoForm({ ...demoForm, notes: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogDemoModal(false)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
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
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
        >
          <div className="panel-strong w-full max-w-md p-6 space-y-4 shadow-sheet-lg">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center border ${
                suspendModalInst.is_active
                  ? "bg-terracotta-soft border-terracotta/25 text-terracotta-ink"
                  : "bg-stamp-soft border-stamp/25 text-stamp-ink"
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div>
              <h3 id="suspend-modal-title" className="font-serif font-medium text-lg text-ink">
                {suspendModalInst.is_active
                  ? `Suspend "${suspendModalInst.name}"?`
                  : `Reactivate "${suspendModalInst.name}"?`}
              </h3>
              <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                {suspendModalInst.is_active ? (
                  <>
                    Suspending this institute will immediately block staff and admin logins and
                    pause scheduled automated dispatches.{" "}
                    <strong className="text-ink">No student or fee data will be deleted.</strong>{" "}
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
                className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspending}
                onClick={() => executeToggleInstitute(suspendModalInst)}
                className={`flex-1 min-h-[44px] rounded-lg text-xs font-medium text-white disabled:opacity-50 ${
                  suspendModalInst.is_active
                    ? "bg-terracotta hover:opacity-90"
                    : "bg-stamp hover:bg-stamp-hover"
                }`}
              >
                {suspending
                  ? "Updating..."
                  : suspendModalInst.is_active
                  ? "Confirm Suspend"
                  : "Confirm Reactivate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
