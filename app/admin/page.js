"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { formatDate } from "@/lib/utils";
import { toast } from "@/components/Toast";
import { PLANS } from "@/lib/plans";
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
} from "lucide-react";

const TABS = [
  { id: "tenants", label: "Tenants Ledger", icon: School },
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
    badge: "bg-ochre-soft text-ochre border-ochre/20",
    accent: "border-l-ochre",
  },
  contacted: {
    label: "Contacted",
    badge: "bg-well text-ink border-rule-strong",
    accent: "border-l-ink-muted",
  },
  converted: {
    label: "Converted",
    badge: "bg-stamp-soft text-stamp border-stamp/20",
    accent: "border-l-stamp",
  },
  archived: {
    label: "Archived",
    badge: "bg-well text-ink-subtle border-rule",
    accent: "border-l-rule-strong",
  },
};

const EMPTY_ONBOARD_FORM = {
  name: "",
  admin_name: "",
  email: "",
  password: "",
  contact_phone: "",
  address: "",
  whatsapp_token: "",
  phone_number_id: "",
  invoice_prefix: "INV",
  receipt_prefix: "REC",
  plan_tier: "starter",
  msg_limit_override: "",
};

const EMPTY_DEMO_FORM = {
  institute_name: "",
  contact_name: "",
  contact_phone: "",
  contact_email: "",
  student_count_estimate: "50-200",
  notes: "",
};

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

  // Edit Plan & Quota Modal
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [selectedInstForQuota, setSelectedInstForQuota] = useState(null);
  const [quotaForm, setQuotaForm] = useState({
    plan_tier: "starter",
    msg_limit_override: "",
  });
  const [savingQuota, setSavingQuota] = useState(false);

  // Meta WhatsApp Credentials Modal
  const [metaModalInst, setMetaModalInst] = useState(null);
  const [metaForm, setMetaForm] = useState({
    phone_number_id: "",
    whatsapp_token: "",
  });
  const [savingMeta, setSavingMeta] = useState(false);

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
    }
    init();
  }, [router, fetchInstitutes, fetchAnalytics, fetchDemoRequests, fetchAuditLogs]);

  useEffect(() => {
    const anyModalOpen =
      (showQuotaModal && Boolean(selectedInstForQuota)) ||
      Boolean(metaModalInst) ||
      showOnboardModal ||
      showLogDemoModal ||
      Boolean(suspendModalInst);
    if (!anyModalOpen) return;

    function handleKeyDown(e) {
      if (e.key !== "Escape") return;
      if (suspendModalInst) {
        setSuspendModalInst(null);
      } else if (showLogDemoModal) {
        setShowLogDemoModal(false);
      } else if (showOnboardModal) {
        setShowOnboardModal(false);
      } else if (metaModalInst) {
        setMetaModalInst(null);
      } else if (showQuotaModal) {
        setShowQuotaModal(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showQuotaModal,
    selectedInstForQuota,
    metaModalInst,
    showOnboardModal,
    showLogDemoModal,
    suspendModalInst,
  ]);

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

  async function handleSaveQuota(e) {
    e.preventDefault();
    if (!selectedInstForQuota) return;
    setSavingQuota(true);

    try {
      const res = await fetch(`/api/admin/institutes/${selectedInstForQuota.id}/quota`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_tier: quotaForm.plan_tier,
          msg_limit_override: quotaForm.msg_limit_override === "" ? null : quotaForm.msg_limit_override,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setShowQuotaModal(false);
        fetchInstitutes();
        fetchAnalytics();
        toast.success("WhatsApp quota & plan updated.");
      } else {
        toast.error(json.error || "Failed to update quota");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingQuota(false);
    }
  }

  async function handleSaveMetaCredentials(e) {
    e.preventDefault();
    if (!metaModalInst) return;
    setSavingMeta(true);

    try {
      const payload = {
        id: metaModalInst.id,
        phone_number_id: metaForm.phone_number_id.trim() || null,
      };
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
        toast.success(`Meta WhatsApp credentials updated for ${metaModalInst.name}.`);
      } else {
        toast.error(json.error || "Failed to update Meta credentials");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingMeta(false);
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

    const hasCreds = Boolean(inst.whatsapp_token && inst.phone_number_id);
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

  if (loading) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-stamp border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono text-ink-muted">Loading platform ledger...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Navbar profile={profile} institute={{ name: "Global Admin Platform" }} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Header Bar */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-5 border-b border-rule">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-ink-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-stamp" />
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
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white text-xs font-medium rounded-lg border border-stamp"
            >
              <Plus className="w-4 h-4" />
              <span>Onboard Institute</span>
            </button>
          </div>
        </header>

        {/* Overview KPI Strip */}
        <section aria-label="Platform Overview" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-4 bg-sheet border border-rule rounded-lg col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Active MRR</span>
              <IndianRupee className="w-3.5 h-3.5 text-stamp" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              ₹{totalMRR.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-ink-muted mt-1 tnum">
              Monthly active run-rate
            </div>
          </div>

          <div className="p-4 bg-sheet border border-rule rounded-lg">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Institutes</span>
              <School className="w-3.5 h-3.5 text-ink-muted" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">{totalTenants}</div>
            <div className="text-[11px] text-stamp mt-1 font-medium tnum">
              {activeTenants} active · {Math.max(0, totalTenants - activeTenants)} suspended
            </div>
          </div>

          <div className="p-4 bg-sheet border border-rule rounded-lg">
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

          <div className="p-4 bg-sheet border border-rule rounded-lg">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">WhatsApp (Mo)</span>
              <MessageSquare className="w-3.5 h-3.5 text-stamp" />
            </div>
            <div className="text-2xl font-semibold text-ink tnum mt-1.5">
              {messagesThisMonth.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-ink-muted mt-1 flex items-center gap-1 tnum">
              {msgGrowth >= 0 ? (
                <span className="text-stamp inline-flex items-center gap-0.5 font-medium">
                  <TrendingUp className="w-3 h-3" /> +{msgGrowth}%
                </span>
              ) : (
                <span className="text-terracotta inline-flex items-center gap-0.5 font-medium">
                  <TrendingDown className="w-3 h-3" /> {msgGrowth}%
                </span>
              )}
              <span>vs {messagesPrevMonth.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <div className="p-4 bg-sheet border border-rule rounded-lg col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-ink-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Tenant Health</span>
              <Activity className={`w-3.5 h-3.5 ${dormantTenants > 0 ? "text-ochre" : "text-stamp"}`} />
            </div>
            {dormantTenants > 0 ? (
              <>
                <div className="text-2xl font-semibold text-ochre tnum mt-1.5">{dormantTenants}</div>
                <div className="text-[11px] text-ochre mt-1 font-medium">
                  Dormant (&gt;14d no dispatches)
                </div>
              </>
            ) : (
              <>
                <div className="text-base font-semibold text-stamp mt-2 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All Active</span>
                </div>
                <div className="text-[11px] text-ink-muted mt-1">Zero dormant tenants flagged</div>
              </>
            )}
          </div>
        </section>

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Admin Console Views"
            onKeyDown={handleTabListKeyDown}
            className="inline-flex items-center gap-1 p-1 bg-well border border-rule rounded-lg overflow-x-auto max-w-full"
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
                      ? "bg-ink text-paper"
                      : "text-ink-muted hover:text-ink hover:bg-paper/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === "tenants" && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono tnum ${
                        isActive ? "bg-paper/15 text-paper" : "bg-sheet text-ink-muted border border-rule"
                      }`}
                    >
                      {institutes.length}
                    </span>
                  )}
                  {tab.id === "demos" && newDemoCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono tnum ${
                        isActive ? "bg-ochre text-white" : "bg-ochre-soft text-ochre"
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
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-sheet border border-rule rounded-lg p-3">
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
                          ? "bg-ink text-paper border-ink"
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
            <div className="hidden md:block bg-sheet border border-rule rounded-lg overflow-hidden">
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
                        const hasWhatsApp = Boolean(inst.whatsapp_token && inst.phone_number_id);
                        const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
                        const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
                        const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);

                        const effectiveLimit =
                          inst.effectiveLimit ??
                          (inst.msg_limit_override !== null && inst.msg_limit_override !== undefined
                            ? inst.msg_limit_override
                            : inst.plan_defaults?.msg_limit || 500);
                        const used = inst.messages_sent_this_month || 0;
                        const usagePct =
                          effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 0;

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
                                    style={{ backgroundColor: inst.banner_color || "#1F4E3D" }}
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
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-well text-ink-muted border border-rule font-mono tnum">
                                      {batchCount}b
                                    </span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-well text-ink-muted border border-rule font-mono tnum">
                                      {studentCount}s
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-4 align-middle">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-mono text-ink truncate max-w-[190px]">
                                  {adminProfile?.email || "Unassigned"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyLoginLink(inst)}
                                  title="Copy Portal Login URL"
                                  aria-label={`Copy Portal Login URL for ${inst.name}`}
                                  className="min-w-[44px] min-h-[44px] rounded text-ink-muted hover:text-ink hover:bg-well inline-flex items-center justify-center shrink-0"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-stamp" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              {adminProfile?.password_changed === false ? (
                                <span className="text-[11px] text-ochre block mt-0.5 font-medium">
                                  Pending 1st login setup
                                </span>
                              ) : (
                                <span className="text-[11px] text-ink-subtle block mt-0.5 tnum">
                                  Since {formatDate(inst.created_at)}
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-4 min-w-[210px] align-middle">
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="capitalize font-medium text-ink">
                                  {inst.plan_tier || "starter"}
                                  {inst.msg_limit_override !== null &&
                                    inst.msg_limit_override !== undefined && (
                                      <span className="text-ochre font-normal ml-1 text-[11px]">
                                        (Override)
                                      </span>
                                    )}
                                </span>
                                <span className="font-mono text-[11px] text-ink-muted tnum">
                                  {used.toLocaleString("en-IN")} /{" "}
                                  {effectiveLimit === 0 ? "Unlimited" : effectiveLimit.toLocaleString("en-IN")}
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
                                <div className="text-[11px] text-stamp font-medium">
                                  Unlimited allowance
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-4 align-middle">
                              <button
                                type="button"
                                onClick={() => {
                                  setMetaModalInst(inst);
                                  setMetaForm({
                                    phone_number_id: inst.phone_number_id || "",
                                    whatsapp_token: "",
                                  });
                                }}
                                title="Configure Meta Phone Number ID & Token"
                                className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded text-[11px] font-medium border ${
                                  hasWhatsApp
                                    ? "bg-stamp-soft text-stamp border-stamp/20 hover:border-stamp/40"
                                    : "bg-ochre-soft text-ochre border-ochre/20 hover:border-ochre/40"
                                }`}
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>{hasWhatsApp ? "Live" : "No Creds"}</span>
                              </button>
                              {inst.phone_number_id && (
                                <div className="text-[10px] font-mono text-ink-subtle mt-0.5 truncate max-w-[120px]">
                                  ID: {inst.phone_number_id}
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-4 text-center align-middle">
                              <div className="inline-flex flex-col items-center gap-1">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border ${
                                    inst.is_active
                                      ? "bg-stamp-soft text-stamp border-stamp/20"
                                      : "bg-terracotta-soft text-terracotta border-terracotta/20"
                                  }`}
                                >
                                  {inst.is_active ? "Active" : "Suspended"}
                                </span>
                                {inst.isDormant && inst.is_active && (
                                  <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-medium bg-ochre-soft text-ochre border border-ochre/20">
                                    Dormant
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-4 text-right align-middle whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedInstForQuota(inst);
                                    setQuotaForm({
                                      plan_tier: inst.plan_tier || "starter",
                                      msg_limit_override:
                                        inst.msg_limit_override !== null &&
                                        inst.msg_limit_override !== undefined
                                          ? String(inst.msg_limit_override)
                                          : "",
                                    });
                                    setShowQuotaModal(true);
                                  }}
                                  className="px-3 min-h-[44px] bg-paper hover:bg-well text-ink border border-rule-strong text-xs font-medium rounded-md inline-flex items-center gap-1"
                                >
                                  <Sliders className="w-3 h-3 text-ink-muted" />
                                  <span>Plan</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSuspendModalInst(inst)}
                                  className={`px-3 min-h-[44px] text-xs font-medium rounded-md border ${
                                    inst.is_active
                                      ? "bg-terracotta-soft/60 hover:bg-terracotta-soft text-terracotta border-terracotta/20"
                                      : "bg-stamp-soft hover:bg-stamp-soft/80 text-stamp border-stamp/20"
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
                <div className="bg-sheet border border-rule rounded-lg p-6 text-center text-xs text-ink-muted">
                  {institutes.length === 0
                    ? 'No institutes registered yet. Tap "Onboard Institute" to provision one.'
                    : "No institutes match the current search or filter."}
                </div>
              ) : (
                filteredInstitutes.map((inst) => {
                  const hasWhatsApp = Boolean(inst.whatsapp_token && inst.phone_number_id);
                  const adminProfile = inst.profiles?.find((p) => p.role === "institute_admin");
                  const studentCount = inst.studentCount ?? (inst.students_count?.[0]?.count || 0);
                  const batchCount = inst.batchCount ?? (inst.batches_count?.[0]?.count || 0);
                  const effectiveLimit =
                    inst.effectiveLimit ??
                    (inst.msg_limit_override !== null && inst.msg_limit_override !== undefined
                      ? inst.msg_limit_override
                      : inst.plan_defaults?.msg_limit || 500);
                  const used = inst.messages_sent_this_month || 0;
                  const usagePct =
                    effectiveLimit > 0 ? Math.min(100, Math.round((used / effectiveLimit) * 100)) : 0;
                  const barColor =
                    usagePct >= 100
                      ? "bg-terracotta"
                      : usagePct >= 80
                      ? "bg-ochre"
                      : "bg-stamp";

                  return (
                    <div
                      key={inst.id}
                      className={`bg-sheet border border-rule border-l-[3px] rounded-lg p-4 space-y-3 ${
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
                          className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                            inst.is_active
                              ? "bg-stamp-soft text-stamp border-stamp/20"
                              : "bg-terracotta-soft text-terracotta border-terracotta/20"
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
                          className="min-h-[44px] min-w-[44px] px-2 text-xs font-medium text-stamp shrink-0 inline-flex items-center justify-center gap-1"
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
                            {effectiveLimit === 0 ? "Unlimited" : effectiveLimit.toLocaleString("en-IN")}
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
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMetaModalInst(inst);
                            setMetaForm({
                              phone_number_id: inst.phone_number_id || "",
                              whatsapp_token: "",
                            });
                          }}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border inline-flex items-center justify-center gap-1 ${
                            hasWhatsApp
                              ? "bg-stamp-soft text-stamp border-stamp/20"
                              : "bg-ochre-soft text-ochre border-ochre/20"
                          }`}
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>{hasWhatsApp ? "Meta" : "Creds"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInstForQuota(inst);
                            setQuotaForm({
                              plan_tier: inst.plan_tier || "starter",
                              msg_limit_override:
                                inst.msg_limit_override !== null &&
                                inst.msg_limit_override !== undefined
                                  ? String(inst.msg_limit_override)
                                  : "",
                            });
                            setShowQuotaModal(true);
                          }}
                          className="min-h-[44px] px-2 rounded-md text-xs font-medium bg-paper border border-rule-strong text-ink inline-flex items-center justify-center gap-1"
                        >
                          <Sliders className="w-3 h-3" />
                          <span>Plan</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSuspendModalInst(inst)}
                          className={`min-h-[44px] px-2 rounded-md text-xs font-medium border ${
                            inst.is_active
                              ? "bg-terracotta-soft/70 text-terracotta border-terracotta/20"
                              : "bg-stamp-soft text-stamp border-stamp/20"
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
        {/* TAB 2: PLATFORM ANALYTICS                                    */}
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
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-md text-xs font-medium text-ink"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? "animate-spin" : ""}`} />
                <span>Reload</span>
              </button>
            </div>

            {loadingAnalytics && !analytics ? (
              <div className="bg-sheet border border-rule rounded-lg p-8 text-center text-xs text-ink-muted">
                Loading analytics ledger...
              </div>
            ) : analytics ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Plan Tier Distribution */}
                <div className="bg-sheet border border-rule rounded-lg p-5 space-y-4">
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
                <div className="bg-sheet border border-rule rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-rule pb-3">
                    <div>
                      <h3 className="text-sm font-medium text-ink">Zero-Dispatch Watchlist</h3>
                      <p className="text-xs text-ink-muted">
                        Active institutes with 0 WhatsApp messages sent this month
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-ochre-soft text-ochre border border-ochre/20 text-xs font-mono tnum">
                      {analytics.dormantCount || 0} flagged
                    </span>
                  </div>

                  {!analytics.dormantInstitutes || analytics.dormantInstitutes.length === 0 ? (
                    <div className="py-6 text-center text-xs text-stamp font-medium">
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

                {/* Recent Audit Events Snapshot */}
                <div className="bg-sheet border border-rule rounded-lg p-5 space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between border-b border-rule pb-3">
                    <h3 className="text-sm font-medium text-ink">Recent Platform Events</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("audit")}
                      className="min-h-[44px] px-2 text-xs font-medium text-stamp hover:underline inline-flex items-center gap-1"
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
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-well border border-rule text-ink shrink-0">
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
              <div className="bg-sheet border border-rule rounded-lg p-6 text-xs text-ink-muted">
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
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-md text-xs font-medium text-ink"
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
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white rounded-md text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Demo Lead</span>
                </button>
              </div>
            </div>

            {demoWarning && (
              <div className="p-3 bg-ochre-soft border border-ochre/25 rounded-lg text-xs text-ochre flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Demo queue notice: {demoWarning}</span>
              </div>
            )}

            <div className="bg-sheet border border-rule rounded-lg overflow-hidden">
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
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            {lead.student_count_estimate && (
                              <span className="px-2 py-0.5 rounded bg-well border border-rule text-[11px] font-mono text-ink-muted tnum">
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
                            className="bg-paper border border-rule-strong rounded-md px-2.5 min-h-[44px] text-xs font-medium text-ink focus:outline-none focus:border-stamp"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="converted">Converted</option>
                            <option value="archived">Archived</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleConvertDemoToOnboard(lead)}
                            className="px-3 min-h-[44px] bg-stamp-soft hover:bg-stamp hover:text-white text-stamp border border-stamp/25 rounded-md text-xs font-medium"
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
                  className="bg-sheet border border-rule-strong rounded-md px-3 min-h-[44px] text-base sm:text-xs text-ink focus:outline-none focus:border-stamp"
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
                  className="inline-flex items-center gap-1.5 px-3 min-h-[44px] bg-sheet hover:bg-well border border-rule-strong rounded-md text-xs font-medium text-ink"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? "animate-spin" : ""}`} />
                  <span>Reload</span>
                </button>
              </div>
            </div>

            {auditWarning && (
              <div className="p-3 bg-ochre-soft border border-ochre/25 rounded-lg text-xs text-ochre flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Audit log notice: {auditWarning}</span>
              </div>
            )}

            <div className="bg-sheet border border-rule rounded-lg overflow-hidden">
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
                            <span className="inline-block px-2 py-0.5 rounded bg-well border border-rule font-mono text-[11px] text-ink">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-ink">
                              {log.entity_name || log.entity_type || "-"}
                            </div>
                            {log.entity_id && (
                              <div className="font-mono text-[10px] text-ink-subtle">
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

      {/* --- MODAL: EDIT PLAN & QUOTA --- */}
      {showQuotaModal && selectedInstForQuota && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quota-modal-title"
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
        >
          <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="quota-modal-title" className="font-serif font-medium text-lg text-ink">
                  Edit Plan &amp; WhatsApp Quota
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

            <form onSubmit={handleSaveQuota} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Plan Tier</label>
                <select
                  value={quotaForm.plan_tier}
                  onChange={(e) => setQuotaForm({ ...quotaForm, plan_tier: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] text-ink focus:outline-none focus:border-stamp"
                >
                  <option value="starter">Starter (Default: 500 msgs/mo)</option>
                  <option value="growth">Growth (Default: 2,000 msgs/mo)</option>
                  <option value="pro">Pro (Default: 5,000 msgs/mo)</option>
                  <option value="enterprise">Enterprise (Default: 15,000 msgs/mo)</option>
                  <option value="custom">Custom Deal (Custom limit)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Custom Monthly Limit Override
                </label>
                <input
                  type="number"
                  placeholder="Leave blank to use plan default"
                  value={quotaForm.msg_limit_override}
                  onChange={(e) =>
                    setQuotaForm({ ...quotaForm, msg_limit_override: e.target.value })
                  }
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono tnum text-ink focus:outline-none focus:border-stamp"
                />
                <p className="text-[11px] text-ink-muted mt-1">
                  Leave blank to use plan default. Set to 0 for unlimited enterprise access.
                </p>
              </div>

              <div className="p-3 bg-well rounded-lg border border-rule text-xs space-y-1">
                <div className="text-ink-muted flex justify-between">
                  <span>Current usage this month:</span>
                  <span className="font-mono font-semibold text-ink tnum">
                    {(selectedInstForQuota.messages_sent_this_month || 0).toLocaleString("en-IN")} messages
                  </span>
                </div>
                <div className="text-ink-subtle text-[11px]">
                  Resets automatically on the 1st of next month.
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuotaModal(false)}
                  className="flex-1 min-h-[44px] bg-well hover:bg-rule text-ink rounded-lg text-xs font-medium border border-rule-strong"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuota}
                  className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingQuota ? "Saving..." : "Save Quota"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL: META WHATSAPP CREDENTIALS --- */}
      {metaModalInst && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="meta-modal-title"
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
        >
          <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-start border-b border-rule pb-3">
              <div>
                <h3 id="meta-modal-title" className="font-serif font-medium text-lg text-ink">
                  Meta WhatsApp Credentials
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

            <form onSubmit={handleSaveMetaCredentials} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Meta Phone Number ID
                </label>
                <input
                  type="text"
                  placeholder="1092837465..."
                  value={metaForm.phone_number_id}
                  onChange={(e) => setMetaForm({ ...metaForm, phone_number_id: e.target.value })}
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
                  onChange={(e) => setMetaForm({ ...metaForm, whatsapp_token: e.target.value })}
                  className="w-full bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm min-h-[42px] font-mono text-ink focus:outline-none focus:border-stamp"
                />
                <p className="text-[11px] text-ink-muted mt-1">
                  Only Global Admins can view or rotate Meta Cloud API credentials.
                </p>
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
                  className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {savingMeta ? "Saving..." : "Save Credentials"}
                </button>
              </div>
            </form>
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
          <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-lg p-6 space-y-4 my-8 shadow-xl">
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
              <div className="p-3 bg-terracotta-soft border border-terracotta/25 rounded-lg text-xs text-terracotta flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{onboardError}</span>
              </div>
            )}

            <form onSubmit={handleOnboard} className="space-y-4">
              <div className="space-y-3">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-stamp">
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
                    <label className="block text-xs font-medium text-ink mb-1">Contact Phone</label>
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
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-stamp">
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
                  <h4 className="text-[11px] font-mono uppercase tracking-wider text-ochre">
                    Meta WhatsApp Cloud API
                  </h4>
                  <span className="text-[11px] text-ink-subtle">Global Admin only</span>
                </div>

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
                  className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white rounded-lg text-xs font-medium disabled:opacity-50"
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
          <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-md p-6 space-y-4 shadow-xl">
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
                  className="flex-1 min-h-[44px] bg-stamp hover:bg-stamp-hover text-white rounded-lg text-xs font-medium disabled:opacity-50"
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
          <div className="bg-sheet border border-rule-strong rounded-lg w-full max-w-md p-6 space-y-4 shadow-xl">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center border ${
                suspendModalInst.is_active
                  ? "bg-terracotta-soft border-terracotta/25 text-terracotta"
                  : "bg-stamp-soft border-stamp/25 text-stamp"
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
