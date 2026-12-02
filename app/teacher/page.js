"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import ReportCardModal from "@/components/ReportCardModal";
import { toast } from "@/components/Toast";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import useSendCooldown from "@/components/ui/useSendCooldown";
import {
  Calendar,
  CalendarOff,
  Check,
  X,
  Send,
  Award,
  FileText,
  Users,
  AlertCircle,
  CheckCircle2,
  Plus,
  UploadCloud,
  Download,
  Search,
  Filter,
} from "lucide-react";

export default function TeacherPortal() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [institute, setInstitute] = useState(null);
  const [loading, setLoading] = useState(true);

  // Batches
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [students, setStudents] = useState([]);

  // Active Tab: "attendance" | "marks" | "students"
  const [activeTab, setActiveTab] = useState("attendance");

  // Attendance State
  const [attDate, setAttDate] = useState(new Date().toISOString().split("T")[0]);
  const [isHoliday, setIsHoliday] = useState(false);
  const [holidayTitle, setHolidayTitle] = useState("");
  const [attendance, setAttendance] = useState({}); // { studentId: "present" | "absent" }
  const [savingAtt, setSavingAtt] = useState(false);
  const [clearingAtt, setClearingAtt] = useState(false);
  const [sendingAlerts, setSendingAlerts] = useState(false);
  // A second tap on Send straight after the first would bill the same parent
  // twice, so both dispatch buttons stay locked for five seconds.
  const absenceCooldown = useSendCooldown(5);
  const [alertsProgress, setAlertsProgress] = useState("");
  const [attMessage, setAttMessage] = useState("");

  // Roll-call & Roster filters
  const [searchQuery, setSearchQuery] = useState("");
  const [absentOnly, setAbsentOnly] = useState(false);

  // Marks State
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [marksState, setMarksState] = useState({}); // { studentId: score }
  const [savingMarks, setSavingMarks] = useState(false);
  const [sendingMarks, setSendingMarks] = useState(false);
  const marksCooldown = useSendCooldown(5);
  const [marksProgress, setMarksProgress] = useState("");
  const [marksMessage, setMarksMessage] = useState("");
  const [showNewAssessment, setShowNewAssessment] = useState(false);
  const excelMarksInputRef = useRef(null);
  const [newAssessment, setNewAssessment] = useState({
    title: "",
    subject: "Maths",
    max_marks: "100",
    date: new Date().toISOString().split("T")[0],
  });

  // Tab refs for Left/Right arrow-key navigation
  const tabRefs = useRef({});

  // Report Card Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedStudentForReport, setSelectedStudentForReport] = useState(null);
  const [studentReportData, setStudentReportData] = useState({ stats: null, results: [] });

  // Close open modals on Escape
  useEffect(() => {
    if (!showNewAssessment && !reportModalOpen) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        if (showNewAssessment) setShowNewAssessment(false);
        if (reportModalOpen) setReportModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showNewAssessment, reportModalOpen]);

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
      setProfile(data.profile);
      setInstitute(data.institute);
      setLoading(false);

      fetchTeacherBatches();
    }
    init();
  }, []);

  async function fetchTeacherBatches() {
    try {
      const res = await fetch("/api/batches");
      const json = await res.json();
      if (json.data && json.data.length > 0) {
        setBatches(json.data);
        setSelectedBatchId(json.data[0].id);
      }
    } catch (err) {
      console.error("Batches error:", err);
    }
  }

  // When selected batch changes, fetch its students, assessments, and date attendance
  useEffect(() => {
    if (!selectedBatchId) return;
    setAttendance({});
    setAttMessage("");
    setMarksMessage("");
    setSearchQuery("");
    setAbsentOnly(false);
    fetchStudents(selectedBatchId);
    fetchAssessments(selectedBatchId);
    fetchAttendanceForDate(selectedBatchId, attDate);
  }, [selectedBatchId]);

  // When date changes, refresh attendance session for that date
  useEffect(() => {
    if (selectedBatchId && attDate) {
      setAttMessage("");
      fetchAttendanceForDate(selectedBatchId, attDate);
    }
  }, [attDate]);

  async function fetchStudents(batchId) {
    try {
      const res = await fetch(`/api/students?batch_id=${batchId}`);
      const json = await res.json();
      if (json.data) {
        setStudents(json.data);
        // Default attendance state to all present while preserving any already-loaded session records
        setAttendance((prev) => {
          const initial = {};
          json.data.forEach((s) => {
            initial[s.id] = prev[s.id] || "present";
          });
          return initial;
        });
      }
    } catch (err) {
      console.error("Students error:", err);
    }
  }

  async function fetchAttendanceForDate(batchId, date) {
    try {
      const res = await fetch(`/api/attendance/sessions?batch_id=${batchId}&date=${date}`);
      const json = await res.json();
      if (json.data) {
        setIsHoliday(Boolean(json.data.is_holiday));
        setHolidayTitle(json.data.holiday_title || "");
        if (json.data.records) {
          const map = {};
          json.data.records.forEach((r) => {
            map[r.student_id] = r.status;
          });
          setAttendance((prev) => {
            const next = {};
            Object.keys(prev).forEach((id) => {
              next[id] = "present";
            });
            return { ...next, ...map };
          });
        }
      } else {
        setIsHoliday(false);
        setHolidayTitle("");
        setAttendance((prev) => {
          const reset = {};
          Object.keys(prev).forEach((id) => {
            reset[id] = "present";
          });
          return reset;
        });
      }
    } catch (err) {
      console.error("Attendance fetch error:", err);
    }
  }

  async function fetchAssessments(batchId) {
    try {
      const res = await fetch(`/api/assessments?batch_id=${batchId}`);
      const json = await res.json();
      if (json.data) {
        setAssessments(json.data);
        if (json.data.length > 0) {
          setSelectedAssessmentId(json.data[0].id);
          fetchAssessmentResults(json.data[0].id);
        } else {
          setSelectedAssessmentId("");
          setMarksState({});
        }
      }
    } catch (err) {
      console.error("Assessments error:", err);
    }
  }

  async function fetchAssessmentResults(assessmentId) {
    if (!assessmentId) return;
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/results`);
      const json = await res.json();
      if (json.results) {
        const scores = {};
        json.results.forEach((r) => {
          scores[r.student_id] = r.marks_obtained;
        });
        setMarksState(scores);
      }
    } catch (err) {
      console.error("Results fetch error:", err);
    }
  }

  async function handleClearAttendance() {
    if (!selectedBatchId || !attDate) return;
    if (
      !confirm(
        `Clear the saved attendance for ${attDate}? Every present and absent mark for that day is removed so you can take it again.`
      )
    ) {
      return;
    }

    setClearingAtt(true);
    try {
      const res = await fetch(
        `/api/attendance/sessions?batch_id=${encodeURIComponent(selectedBatchId)}&date=${encodeURIComponent(attDate)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (json.success) {
        setAttMessage("Attendance cleared for this date");
        toast.success("Saved attendance cleared for this date.");
        markAllPresent();
      } else {
        toast.error(json.error || "Failed to clear attendance");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setClearingAtt(false);
    }
  }

  // --- Attendance Actions ---
  function markAllPresent() {
    const updated = {};
    students.forEach((s) => {
      updated[s.id] = "present";
    });
    setAttendance(updated);
    setAbsentOnly(false);
  }

  function toggleAttendance(studentId) {
    setAttendance((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === "absent" ? "present" : "absent",
    }));
  }

  async function handleSaveAttendance() {
    setSavingAtt(true);
    setAttMessage("");
    try {
      const records = students.map((s) => ({
        student_id: s.id,
        status: attendance[s.id] || "present",
      }));

      const res = await fetch("/api/attendance/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: selectedBatchId,
          date: attDate,
          is_holiday: isHoliday,
          holiday_title: holidayTitle,
          records,
        }),
      });

      const json = await res.json();
      if (json.success) {
        const savedAbsent = records.filter((r) => r.status === "absent").length;
        setAttMessage(isHoliday ? "Marked as holiday" : "Attendance saved");
        toast.success(isHoliday ? "Date marked as holiday." : "Attendance saved successfully.");
        if (!isHoliday && savedAbsent > 0) {
          const notifyNow = confirm(
            `${savedAbsent} student${savedAbsent === 1 ? " was" : "s were"} marked absent. Send WhatsApp absence alerts to their parents now?`
          );
          if (notifyNow) await handleSendAbsenceAlerts(true);
        }
      } else {
        setAttMessage(`Failed: ${json.error}`);
        toast.error(`Failed: ${json.error}`);
      }
    } catch (err) {
      setAttMessage(`Error: ${err.message}`);
      toast.error(`Error: ${err.message}`);
    } finally {
      setSavingAtt(false);
    }
  }

  async function handleSendAbsenceAlerts(skipConfirm = false) {
    const absents = students.filter((s) => attendance[s.id] === "absent");
    if (absents.length === 0) {
      toast.info("No students marked absent.");
      return;
    }

    if (!skipConfirm && !confirm(`Send WhatsApp alerts to parents of ${absents.length} absent students?`)) {
      return;
    }

    setSendingAlerts(true);
    setAlertsProgress(`0/${absents.length}`);
    try {
      // The server reads this session's absent records itself, so a present
      // student can never be alerted even if the list on screen were wrong.
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "attendance_absent",
          batch_id: selectedBatchId,
          date: attDate,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (json.success) {
        toast.success(
          `Dispatched absence alerts: ${json.successCount} sent, ${json.failedCount} failed.`
        );
        if (json.stampError) {
          toast.error(
            "Alerts were sent, but the one-time send stamps did not save. Sending again would message those parents twice."
          );
        }
      } else {
        const prefix = json.partial
          ? `Sent ${json.successCount} before stopping: `
          : "Failed to dispatch: ";
        toast.error(`${prefix}${json.error}`);
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setSendingAlerts(false);
      setAlertsProgress("");
      absenceCooldown.start();
    }
  }

  // --- Marks Actions ---
  function handleExcelMarksUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(evt.target?.result, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rawJson = XLSX.utils.sheet_to_json(sheet);

        if (rawJson.length === 0) {
          toast.error("Excel file is empty");
          return;
        }

        const newScores = { ...marksState };
        let matchedCount = 0;

        rawJson.forEach((row) => {
          const lower = {};
          Object.keys(row).forEach((k) => {
            lower[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = row[k];
          });

          const rollVal = String(lower.roll || lower.rollno || "").trim();
          const nameVal = String(lower.name || lower.studentname || "").toLowerCase().trim();
          const scoreVal = lower.marks !== undefined ? lower.marks : lower.score;

          if (scoreVal === undefined) return;

          const matchedStudent = students.find((s) => {
            if (rollVal && s.roll_no && String(s.roll_no).trim() === rollVal) return true;
            if (nameVal && s.full_name?.toLowerCase().trim() === nameVal) return true;
            return false;
          });

          if (matchedStudent) {
            newScores[matchedStudent.id] = Number(scoreVal);
            matchedCount++;
          }
        });

        setMarksState(newScores);
        toast.success(`Auto-filled scores for ${matchedCount} students from Excel`);
      } catch (err) {
        toast.error("Failed to parse marks Excel: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function handleExportMarksExcel() {
    const curAssessment = assessments.find((a) => a.id === selectedAssessmentId);
    if (!curAssessment) return;

    try {
      const XLSX = await import("xlsx");
      const rows = students.map((s) => {
        const score = marksState[s.id] ?? "";
        const max = curAssessment.max_marks;
        let grade = "-";
        if (score !== "") {
          const pct = (Number(score) / max) * 100;
          if (pct >= 90) grade = "A+";
          else if (pct >= 80) grade = "A";
          else if (pct >= 70) grade = "B+";
          else if (pct >= 60) grade = "B";
          else if (pct >= 50) grade = "C";
          else if (pct >= 35) grade = "D";
          else grade = "F";
        }
        return {
          "Roll No": s.roll_no || "",
          "Student Name": s.full_name,
          "Guardian Phone": s.guardian_phone,
          "Marks Obtained": score,
          "Max Marks": max,
          Grade: grade,
        };
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Scores");
      XLSX.writeFile(wb, `${curAssessment.title.replace(/[^a-z0-9]/gi, "_")}_Scores.xlsx`);
    } catch (err) {
      toast.error("Failed to export marks Excel: " + err.message);
    }
  }

  async function handleCreateAssessment(e) {
    e.preventDefault();
    try {
      const res = await fetch("/api/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: selectedBatchId,
          ...newAssessment,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setShowNewAssessment(false);
        fetchAssessments(selectedBatchId);
        toast.success("Assessment created successfully!");
      } else {
        toast.error(json.error || "Failed to create assessment");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleSaveMarks() {
    if (!selectedAssessmentId) return;
    setSavingMarks(true);
    setMarksMessage("");

    try {
      const results = Object.entries(marksState).map(([studentId, score]) => ({
        student_id: studentId,
        marks_obtained: Number(score),
      }));

      const res = await fetch(`/api/assessments/${selectedAssessmentId}/results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results }),
      });

      const json = await res.json();
      if (json.success) {
        const notified = json.alerts?.successCount || 0;
        setMarksMessage(notified > 0 ? `Marks saved. ${notified} parents notified.` : "Marks saved successfully");
        toast.success(notified > 0 ? `Marks saved. ${notified} parents notified on WhatsApp.` : "Marks saved successfully!");
        if (json.alerts?.stampError) {
          toast.error(
            "Marks were sent, but the send stamps did not save. Resending would message those parents twice."
          );
        }
      } else {
        setMarksMessage(`Failed: ${json.error}`);
        toast.error(`Failed to save marks: ${json.error}`);
      }
    } catch (err) {
      setMarksMessage(`Error: ${err.message}`);
      toast.error(`Error: ${err.message}`);
    } finally {
      setSavingMarks(false);
    }
  }

  async function handleSendMarksAlerts() {
    if (!selectedAssessmentId) {
      toast.info("Select an assessment first.");
      return;
    }

    if (!confirm("Resend WhatsApp marks updates to every scored student?")) {
      return;
    }

    setSendingMarks(true);
    setMarksProgress("...");
    try {
      // Marks already go out when they are saved. This button is the explicit
      // resend after a correction, so it asks the server to allow one.
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "marks_update",
          assessment_id: selectedAssessmentId,
          resend: true,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (json.success) {
        toast.success(`Dispatched marks: ${json.successCount} sent, ${json.failedCount} failed.`);
        if (json.stampError) {
          toast.error(
            "Marks were sent, but the send stamps did not save. Resending would message those parents twice."
          );
        }
      } else {
        const prefix = json.partial ? `Sent ${json.successCount} before stopping: ` : "Failed: ";
        toast.error(`${prefix}${json.error}`);
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setSendingMarks(false);
      setMarksProgress("");
      marksCooldown.start();
    }
  }

  // --- Report Card View ---
  async function openReportCard(student) {
    setSelectedStudentForReport(student);
    try {
      setStudentReportData({
        stats: { total: 45, holidays: 5, present: 38 },
        results: assessments.map((a) => ({
          id: a.id,
          marks_obtained: marksState[student.id] || 78,
          grade: "A",
          assessment: a,
        })),
      });
      setReportModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  }

  // Derived roll-call counts and filtered student lists
  const absentCount = students.filter((s) => attendance[s.id] === "absent").length;
  const presentCount = Math.max(0, students.length - absentCount);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRollCallStudents = students.filter((s) => {
    const matchesSearch =
      !normalizedQuery ||
      s.full_name?.toLowerCase().includes(normalizedQuery) ||
      String(s.roll_no || "").toLowerCase().includes(normalizedQuery);
    const matchesAbsent = !absentOnly || attendance[s.id] === "absent";
    return matchesSearch && matchesAbsent;
  });

  const filteredRosterStudents = students.filter((s) => {
    if (!normalizedQuery) return true;
    return (
      s.full_name?.toLowerCase().includes(normalizedQuery) ||
      String(s.roll_no || "").toLowerCase().includes(normalizedQuery)
    );
  });

  if (loading) {
    return <PortalSkeleton label="Loading faculty clipboard" tiles={3} />;
  }

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <Navbar profile={profile} institute={institute} />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6"
      >
        {/* Top Context Bar: Batch Selector + Date Picker + Explicit Holiday / No-Class Toggle */}
        <section
          aria-label="Classroom session context"
          className="panel p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rule pb-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-stamp-ink font-medium block">
                Faculty Clipboard
              </span>
              <h1 className="font-serif text-2xl sm:text-3xl font-medium text-ink tracking-tight">
                {profile?.full_name ? `${profile.full_name}'s Classroom` : "Classroom Register"}
              </h1>
            </div>
            <div className="inline-flex items-center gap-2 self-start sm:self-auto px-2.5 py-1 rounded bg-well border border-rule text-xs font-medium text-ink-muted tnum">
              <Users className="w-3.5 h-3.5 text-stamp-ink" />
              <span>{students.length} students enrolled</span>
            </div>
          </div>

          {batches.length === 0 ? (
            <div className="py-4 px-4 rounded-md bg-well border border-rule text-xs text-ink-muted">
              No batches are assigned to your faculty profile yet. Ask your institute director to
              assign your batch schedule.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Batch Selector */}
              <div className="md:col-span-5">
                <label
                  htmlFor="teacher-batch-select"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
                >
                  Batch
                </label>
                <select
                  id="teacher-batch-select"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm font-medium text-ink focus:outline-none focus:border-stamp"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.academic_year || "2026-2027"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Picker */}
              <div className="md:col-span-4">
                <label
                  htmlFor="teacher-session-date"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
                >
                  Roll-Call Date
                </label>
                <input
                  id="teacher-session-date"
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm font-medium text-ink tnum focus:outline-none focus:border-stamp"
                />
                <button
                  type="button"
                  onClick={handleClearAttendance}
                  disabled={clearingAtt || !selectedBatchId}
                  className="w-full mt-2 min-h-[40px] px-3 rounded-md bg-paper hover:bg-well text-ink-muted border border-rule text-[11px] font-medium disabled:opacity-50"
                  title="Delete the saved session for this date and take it again"
                >
                  {clearingAtt ? "Clearing..." : "Clear saved day"}
                </button>
              </div>

              {/* Explicit Holiday / No-Class Toggle */}
              <div className="md:col-span-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                  Session Status
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isHoliday}
                  onClick={() => setIsHoliday((prev) => !prev)}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-md border text-sm font-medium flex items-center justify-between gap-2 ${
                    isHoliday
                      ? "bg-ochre-soft border-ochre/40 text-ochre-ink"
                      : "bg-paper border-rule-strong text-ink hover:bg-well"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <CalendarOff className="w-4 h-4 shrink-0" />
                    <span className="truncate">Holiday / No Class</span>
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5  shrink-0 flex items-center ${
                      isHoliday ? "bg-ochre justify-end" : "bg-rule-strong justify-start"
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-sheet shadow-sm" />
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Holiday Note Input (Visible when Holiday / No Class is enabled) */}
          {isHoliday && batches.length > 0 && (
            <div className="pt-1">
              <label
                htmlFor="holiday-title-input"
                className="block text-[11px] font-semibold uppercase tracking-wider text-ochre-ink mb-1.5"
              >
                Holiday / Cancellation Note
              </label>
              <input
                id="holiday-title-input"
                type="text"
                value={holidayTitle}
                onChange={(e) => setHolidayTitle(e.target.value)}
                placeholder="e.g. Festival Holiday or Scheduled Break"
                className="w-full min-h-[44px] bg-ochre-soft/40 border border-ochre/40 rounded-md px-3 py-2 text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-ochre"
              />
            </div>
          )}
        </section>

        {/* 3 Crisp Mode Tabs */}
        <div
          role="tablist"
          aria-label="Faculty clipboard modes"
          className="grid grid-cols-3 gap-1 bg-well p-1 rounded-xl border border-rule"
        >
          {(() => {
            const tabs = [
              { id: "attendance", label: "Roll-Call Attendance", icon: Calendar },
              { id: "marks", label: "Marks & Upload", icon: Award },
              { id: "students", label: "Batch Roster", icon: FileText },
            ];
            return tabs.map((tab, index) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`teacher-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`teacher-panel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                    e.preventDefault();
                    const nextIdx =
                      e.key === "ArrowRight"
                        ? (index + 1) % tabs.length
                        : (index - 1 + tabs.length) % tabs.length;
                    const nextTab = tabs[nextIdx];
                    setActiveTab(nextTab.id);
                    tabRefs.current[nextTab.id]?.focus();
                  }}
                  className={`min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-medium leading-tight text-center ${
                    isActive
                      ? "bg-stamp text-white border border-stamp font-semibold shadow-glow"
                      : "text-ink-muted hover:text-ink hover:bg-sheet/70 border border-transparent"
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            });
          })()}
        </div>

        {/* ============================================================ */}
        {/* TAB 1: ROLL-CALL ATTENDANCE (PRESENT-BY-DEFAULT CLIPBOARD)    */}
        {/* ============================================================ */}
        {activeTab === "attendance" && (
          <div
            role="tabpanel"
            id="teacher-panel-attendance"
            aria-labelledby="teacher-tab-attendance"
            className="space-y-4 fade-in"
          >
            {isHoliday ? (
              <div className="panel p-6 sm:p-10 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-ochre-soft text-ochre-ink flex items-center justify-center mx-auto border border-ochre/20">
                  <CalendarOff className="w-5 h-5" />
                </div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  {holidayTitle || "Holiday / No Class Marked"}
                </h2>
                <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
                  This session date will be excluded from active class counts in student attendance
                  percentage calculations. Save below to record this holiday.
                </p>
              </div>
            ) : (
              <div className="panel overflow-hidden">
                {/* Roll-Call Filter & Quick Reset Toolbar */}
                <div className="p-3 sm:p-4 border-b border-rule bg-paper/60 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                    {/* Quick Name Filter */}
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter by student name or roll no..."
                        aria-label="Filter students by name or roll number"
                        className="w-full min-h-[44px] bg-sheet border border-rule-strong rounded-lg pl-9 pr-11 py-2 text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Clear search filter"
                          className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-subtle hover:text-ink rounded"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Absent Only Filter Pill + Mark All Present */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={absentOnly}
                        onClick={() => setAbsentOnly((prev) => !prev)}
                        className={`flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-semibold tnum ${
                          absentOnly
                            ? "bg-terracotta text-white border-terracotta"
                            : "bg-sheet text-ink border-rule-strong hover:bg-well"
                        }`}
                      >
                        <Filter className="w-3.5 h-3.5" />
                        <span>Absent Only ({absentCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={markAllPresent}
                        disabled={students.length === 0 || absentCount === 0}
                        className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-rule-strong bg-sheet hover:bg-well disabled:opacity-45 text-ink text-xs font-medium"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-stamp-ink" />
                        <span>All Present</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-ink-muted">
                    Present-by-default roster: tap any student row to toggle Present / Absent.
                  </p>
                </div>

                {/* Student Rows (>=48px touch targets) */}
                {students.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs sm:text-sm text-ink-muted">
                    No students enrolled in this batch yet.
                  </div>
                ) : filteredRollCallStudents.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-2.5">
                    <p className="text-xs sm:text-sm text-ink-muted">
                      No students match the current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setAbsentOnly(false);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-md bg-well border border-rule-strong text-xs font-medium text-ink hover:bg-paper"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-rule" role="list" aria-label="Student roll-call list">
                    {filteredRollCallStudents.map((s) => {
                      const isAbsent = attendance[s.id] === "absent";
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => toggleAttendance(s.id)}
                            aria-pressed={isAbsent}
                            aria-label={`${s.full_name}, currently ${
                              isAbsent ? "Absent" : "Present"
                            }. Tap to toggle.`}
                            className={`w-full min-h-[56px] px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-left border-l-[3px] ${
                              isAbsent
                                ? "border-l-terracotta bg-terracotta-soft/35 hover:bg-terracotta-soft/50"
                                : "border-l-stamp bg-sheet hover:bg-paper"
                            }`}
                          >
                            <div className="min-w-0 flex items-center gap-3">
                              <span className="font-mono text-xs text-ink-muted tnum w-10 shrink-0">
                                {s.roll_no ? `#${s.roll_no}` : "-"}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm sm:text-[15px] font-medium text-ink truncate">
                                  {s.full_name}
                                </div>
                                <div className="font-mono text-[11px] text-ink-muted tnum truncate">
                                  {s.guardian_phone}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold uppercase tracking-wide border transition-colors ${
                                isAbsent
                                  ? "bg-terracotta text-white border-terracotta"
                                  : "bg-stamp-soft text-stamp-ink border-stamp/25"
                              }`}
                            >
                              {isAbsent ? (
                                <X className="w-3.5 h-3.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isAbsent ? "Absent" : "Present"}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {/* Sticky Bottom Thumb-Zone Submit Bar */}
            <div
              className="sticky bottom-0 z-20 -mx-4 sm:mx-0 bg-sheet border-t sm:border border-rule-strong sm:rounded-lg px-4 pt-3 shadow-[0_-4px_16px_rgba(24,23,21,0.06)] sm:shadow-sm"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {/* Live Counts & Status */}
                <div className="flex items-center justify-between sm:justify-start gap-3">
                  {isHoliday ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ochre-ink">
                      <CalendarOff className="w-3.5 h-3.5" />
                      <span>Holiday session selected</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-2 text-xs font-medium tnum">
                      <span className="px-2 py-0.5 rounded-md bg-stamp-soft text-stamp-ink font-semibold">
                        {presentCount} Present
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          absentCount > 0
                            ? "bg-terracotta-soft text-terracotta-ink"
                            : "bg-well text-ink-muted"
                        }`}
                      >
                        {absentCount} Absent
                      </span>
                    </div>
                  )}

                  {attMessage && (
                    <span
                      className={`text-xs font-medium ${
                        attMessage.startsWith("Failed") || attMessage.startsWith("Error")
                          ? "text-terracotta-ink"
                          : "text-stamp-ink"
                      }`}
                    >
                      {attMessage}
                    </span>
                  )}
                </div>

                {/* Primary Thumb-Zone Actions */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {!isHoliday && (
                    <button
                      type="button"
                      onClick={() => handleSendAbsenceAlerts()}
                      disabled={sendingAlerts || absenceCooldown.locked || absentCount === 0}
                      title={
                        absenceCooldown.locked
                          ? `Wait ${absenceCooldown.remaining}s before sending again`
                          : "Send absence alerts to the parents of absent students"
                      }
                      className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-terracotta hover:opacity-90 disabled:bg-well disabled:text-ink-subtle disabled:border disabled:border-rule text-white text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {sendingAlerts
                          ? `Sending (${alertsProgress || "..."})`
                          : absenceCooldown.locked
                          ? `Wait ${absenceCooldown.remaining}s`
                          : "Send Absent Alerts"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveAttendance}
                    disabled={savingAtt || batches.length === 0}
                    className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-md bg-stamp hover:bg-stamp-hover disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {savingAtt
                        ? "Saving..."
                        : isHoliday
                        ? "Save Holiday"
                        : "Save Attendance"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: MARKS & ASSESSMENT SCORING (.XLSX UPLOAD & ENTRY)      */}
        {/* ============================================================ */}
        {activeTab === "marks" && (
          <div
            role="tabpanel"
            id="teacher-panel-marks"
            aria-labelledby="teacher-tab-marks"
            className="space-y-4 fade-in"
          >
            <div className="panel p-4 sm:p-6 space-y-5">
              {/* Assessment Selector & Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-rule pb-5">
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="assessment-select"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
                  >
                    Assessment / Test
                  </label>
                  <select
                    id="assessment-select"
                    value={selectedAssessmentId}
                    onChange={(e) => {
                      setSelectedAssessmentId(e.target.value);
                      fetchAssessmentResults(e.target.value);
                    }}
                    className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink font-medium focus:outline-none focus:border-stamp"
                  >
                    {assessments.length === 0 ? (
                      <option value="">No assessments created yet</option>
                    ) : (
                      assessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.subject} | Max: {a.max_marks})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => excelMarksInputRef.current?.click()}
                    disabled={!selectedAssessmentId}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-paper hover:bg-well disabled:opacity-45 text-ink text-xs font-semibold rounded-md border border-rule-strong"
                  >
                    <UploadCloud className="w-3.5 h-3.5 text-stamp-ink" />
                    <span>Import .xlsx</span>
                  </button>
                  <input
                    ref={excelMarksInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleExcelMarksUpload}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={handleExportMarksExcel}
                    disabled={!selectedAssessmentId}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-paper hover:bg-well disabled:opacity-45 text-ink text-xs font-semibold rounded-md border border-rule-strong"
                  >
                    <Download className="w-3.5 h-3.5 text-ink-muted" />
                    <span>Export .xlsx</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowNewAssessment(true)}
                    disabled={batches.length === 0}
                    className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-stamp hover:bg-stamp-hover disabled:opacity-45 text-white text-xs font-semibold rounded-md"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Assessment</span>
                  </button>
                </div>
              </div>

              {/* Assessment Summary Cards & Scoring Ledger */}
              {selectedAssessmentId ? (
                (() => {
                  const curAssessment = assessments.find((a) => a.id === selectedAssessmentId);
                  const enteredScores = Object.values(marksState)
                    .filter((v) => v !== "" && v !== undefined)
                    .map(Number);
                  const avgScore =
                    enteredScores.length > 0
                      ? (
                          enteredScores.reduce((a, b) => a + b, 0) / enteredScores.length
                        ).toFixed(1)
                      : 0;
                  const maxScore = enteredScores.length > 0 ? Math.max(...enteredScores) : 0;
                  const minScore = enteredScores.length > 0 ? Math.min(...enteredScores) : 0;
                  const passCount = enteredScores.filter(
                    (s) => s >= (curAssessment?.max_marks || 100) * 0.35
                  ).length;
                  const passRate =
                    enteredScores.length > 0
                      ? Math.round((passCount / enteredScores.length) * 100)
                      : 0;

                  return (
                    <>
                      {/* Performance Ledger Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 bg-paper border border-rule rounded-md">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                            Class Average
                          </span>
                          <div className="text-xl font-bold font-mono text-ink tnum mt-1">
                            {avgScore}{" "}
                            <span className="text-xs text-ink-muted font-normal">
                              / {curAssessment?.max_marks}
                            </span>
                          </div>
                        </div>
                        <div className="p-3.5 bg-paper border border-rule rounded-md">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                            Highest Score
                          </span>
                          <div className="text-xl font-bold font-mono text-stamp-ink tnum mt-1">
                            {maxScore}
                          </div>
                        </div>
                        <div className="p-3.5 bg-paper border border-rule rounded-md">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                            Lowest Score
                          </span>
                          <div className="text-xl font-bold font-mono text-ochre-ink tnum mt-1">
                            {minScore}
                          </div>
                        </div>
                        <div className="p-3.5 bg-paper border border-rule rounded-md">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                            Pass Rate (&gt;=35%)
                          </span>
                          <div className="text-xl font-bold font-mono text-ink tnum mt-1">
                            {passRate}%
                          </div>
                        </div>
                      </div>

                      {/* Mobile Stacked Score Cards (390px Ergonomics) */}
                      <div className="md:hidden border border-rule rounded-md divide-y divide-rule overflow-hidden">
                        {students.map((s) => {
                          const maxMarks = curAssessment?.max_marks || 100;
                          return (
                            <div
                              key={s.id}
                              className="p-3.5 bg-sheet flex items-center justify-between gap-3 min-h-[60px]"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-ink truncate">
                                  {s.full_name}
                                </div>
                                <div className="font-mono text-[11px] text-ink-muted tnum mt-0.5">
                                  Roll {s.roll_no ? `#${s.roll_no}` : "-"} | Max {maxMarks}
                                </div>
                              </div>
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                max={maxMarks}
                                aria-label={`Marks for ${s.full_name} out of ${maxMarks}`}
                                value={marksState[s.id] ?? ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMarksState((prev) => ({ ...prev, [s.id]: val }));
                                }}
                                placeholder="0"
                                className="w-24 min-h-[44px] bg-paper border border-rule-strong rounded-lg px-2.5 py-2 text-center font-mono font-semibold text-base text-ink tnum focus:outline-none focus:border-stamp shrink-0"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Hairline Marks Ledger Table */}
                      <div className="hidden md:block border border-rule rounded-md overflow-hidden">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-well text-ink-muted text-[11px] uppercase tracking-wider font-semibold border-b border-rule">
                            <tr>
                              <th className="py-2.5 px-4">Roll</th>
                              <th className="py-2.5 px-4">Student Name</th>
                              <th className="py-2.5 px-4 text-right">Max Marks</th>
                              <th className="py-2.5 px-4 text-right">Marks Obtained</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-rule">
                            {students.map((s) => {
                              const maxMarks = curAssessment?.max_marks || 100;
                              return (
                                <tr key={s.id} className="hover:bg-paper/70 transition-colors">
                                  <td className="py-2.5 px-4 font-mono text-xs text-ink-muted tnum">
                                    {s.roll_no || "-"}
                                  </td>
                                  <td className="py-2.5 px-4 font-medium text-ink">{s.full_name}</td>
                                  <td className="py-2.5 px-4 text-right font-mono text-xs text-ink-muted tnum">
                                    {maxMarks}
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    <input
                                      type="number"
                                      min="0"
                                      max={maxMarks}
                                      aria-label={`Marks for ${s.full_name} out of ${maxMarks}`}
                                      value={marksState[s.id] ?? ""}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setMarksState((prev) => ({ ...prev, [s.id]: val }));
                                      }}
                                      placeholder="0"
                                      className="w-24 min-h-[40px] bg-paper border border-rule-strong rounded-lg px-2.5 py-1 text-right font-mono font-semibold text-sm text-ink tnum focus:outline-none focus:border-stamp"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Marks Save & Dispatch Footer */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                        <span
                          className={`text-xs font-medium ${
                            marksMessage.startsWith("Failed") || marksMessage.startsWith("Error")
                              ? "text-terracotta-ink"
                              : "text-stamp-ink"
                          }`}
                        >
                          {marksMessage}
                        </span>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={handleSendMarksAlerts}
                            disabled={sendingMarks || marksCooldown.locked}
                            title={
                              marksCooldown.locked
                                ? `Wait ${marksCooldown.remaining}s before sending again`
                                : "Send the marks update to every scored student"
                            }
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-ink hover:bg-ink/90 disabled:opacity-45 text-white text-xs font-semibold rounded-md"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {sendingMarks
                                ? `Dispatching (${marksProgress || "..."})`
                                : marksCooldown.locked
                                ? `Wait ${marksCooldown.remaining}s`
                                : "Send WhatsApp Marks Updates"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveMarks}
                            disabled={savingMarks}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 bg-stamp hover:bg-stamp-hover disabled:opacity-45 text-white text-xs font-semibold rounded-md"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingMarks ? "Saving..." : "Save Scores"}</span>
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="py-12 text-center space-y-2">
                  <Award className="w-7 h-7 text-ink-subtle mx-auto" />
                  <p className="text-xs sm:text-sm text-ink-muted">
                    No assessments created yet for this batch. Click &quot;New Assessment&quot; to
                    begin.
                  </p>
                </div>
              )}
            </div>

            {/* Modal: New Assessment */}
            {showNewAssessment && (
              <div
                className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 modal-fade"
                role="dialog"
                aria-modal="true"
                aria-labelledby="new-assessment-modal-title"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setShowNewAssessment(false);
                }}
              >
                <div className="panel-strong w-full max-w-md p-5 sm:p-6 space-y-4 shadow-sheet-lg">
                  <div className="flex justify-between items-center border-b border-rule pb-3">
                    <h2
                      id="new-assessment-modal-title"
                      className="font-serif text-lg font-medium text-ink"
                    >
                      Create Assessment
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowNewAssessment(false)}
                      aria-label="Close modal"
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-ink-muted hover:text-ink rounded-md hover:bg-well"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <form onSubmit={handleCreateAssessment} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="new-assessment-title"
                        className="block text-xs font-medium text-ink-muted mb-1"
                      >
                        Test Title
                      </label>
                      <input
                        id="new-assessment-title"
                        type="text"
                        required
                        value={newAssessment.title}
                        onChange={(e) =>
                          setNewAssessment({ ...newAssessment, title: e.target.value })
                        }
                        placeholder="e.g. Unit Test 03 - Mechanics"
                        className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="new-assessment-subject"
                          className="block text-xs font-medium text-ink-muted mb-1"
                        >
                          Subject
                        </label>
                        <input
                          id="new-assessment-subject"
                          type="text"
                          required
                          value={newAssessment.subject}
                          onChange={(e) =>
                            setNewAssessment({ ...newAssessment, subject: e.target.value })
                          }
                          placeholder="Physics"
                          className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink focus:outline-none focus:border-stamp"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="new-assessment-max"
                          className="block text-xs font-medium text-ink-muted mb-1"
                        >
                          Maximum Marks
                        </label>
                        <input
                          id="new-assessment-max"
                          type="number"
                          required
                          value={newAssessment.max_marks}
                          onChange={(e) =>
                            setNewAssessment({ ...newAssessment, max_marks: e.target.value })
                          }
                          className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink tnum focus:outline-none focus:border-stamp"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="new-assessment-date"
                        className="block text-xs font-medium text-ink-muted mb-1"
                      >
                        Test Date
                      </label>
                      <input
                        id="new-assessment-date"
                        type="date"
                        required
                        value={newAssessment.date}
                        onChange={(e) =>
                          setNewAssessment({ ...newAssessment, date: e.target.value })
                        }
                        className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg px-3 py-2 text-base sm:text-sm text-ink tnum focus:outline-none focus:border-stamp"
                      />
                    </div>
                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowNewAssessment(false)}
                        className="flex-1 min-h-[44px] py-2 bg-paper hover:bg-well border border-rule-strong text-ink rounded-md text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="flex-1 min-h-[44px] py-2 btn-solid rounded-lg text-xs font-semibold"
                      >
                        Create
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: BATCH ROSTER & PRINTABLE REPORT CARDS                  */}
        {/* ============================================================ */}
        {activeTab === "students" && (
          <div
            role="tabpanel"
            id="teacher-panel-students"
            aria-labelledby="teacher-tab-students"
            className="space-y-4 fade-in"
          >
            <div className="panel p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-4">
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-medium text-ink">
                    Batch Roster &amp; Report Cards
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Inspect academic progress and print official student report cards
                  </p>
                </div>
                <span className="self-start sm:self-auto px-2.5 py-1 rounded bg-well border border-rule text-xs text-ink-muted font-mono tnum">
                  {students.length} Total Students
                </span>
              </div>

              {/* Roster Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student by name or roll no..."
                  aria-label="Search batch roster"
                  className="w-full min-h-[44px] bg-paper border border-rule-strong rounded-lg pl-9 pr-11 py-2 text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-stamp"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear roster search"
                    className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-subtle hover:text-ink rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {filteredRosterStudents.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-ink-muted">
                  No students found in this batch.
                </div>
              ) : (
                <>
                  {/* Mobile Stacked Roster Cards */}
                  <div className="md:hidden border border-rule rounded-md divide-y divide-rule overflow-hidden">
                    {filteredRosterStudents.map((s) => (
                      <div
                        key={s.id}
                        className="p-3.5 bg-sheet border-l-[3px] border-l-stamp flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-serif text-base font-medium text-ink truncate">
                            {s.full_name}
                          </div>
                          <div className="font-mono text-[11px] text-ink-muted tnum mt-0.5 truncate">
                            {s.roll_no ? `#${s.roll_no} | ` : ""}
                            {s.guardian_phone}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openReportCard(s)}
                          className="shrink-0 min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 bg-stamp-soft hover:bg-stamp text-stamp-ink hover:text-white border border-stamp/25 text-xs font-semibold rounded-md"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Report Card</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Hairline Roster Table */}
                  <div className="hidden md:block border border-rule rounded-md overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-well text-ink-muted text-[11px] uppercase tracking-wider font-semibold border-b border-rule">
                        <tr>
                          <th className="py-2.5 px-4">Roll</th>
                          <th className="py-2.5 px-4">Student Name</th>
                          <th className="py-2.5 px-4">Guardian Phone</th>
                          <th className="py-2.5 px-4 text-right">Report Card</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {filteredRosterStudents.map((s) => (
                          <tr key={s.id} className="hover:bg-paper/70 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs text-ink-muted tnum">
                              {s.roll_no || "-"}
                            </td>
                            <td className="py-3 px-4 font-medium text-ink">{s.full_name}</td>
                            <td className="py-3 px-4 font-mono text-xs text-ink-muted tnum">
                              {s.guardian_phone}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openReportCard(s)}
                                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-stamp-soft hover:bg-stamp text-stamp-ink hover:text-white border border-stamp/25 text-xs font-semibold rounded-md"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>View Report Card</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Report Card Modal */}
      <ReportCardModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        student={selectedStudentForReport}
        institute={institute}
        attendanceStats={studentReportData.stats}
        assessmentResults={studentReportData.results}
      />
    </div>
  );
}
