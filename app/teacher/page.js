"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import ReportCardModal from "@/components/ReportCardModal";
import { toast } from "@/components/Toast";
import PortalSkeleton from "@/components/ui/PortalSkeleton";
import PageHeader from "@/components/ui/PageHeader";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import useSendCooldown from "@/components/ui/useSendCooldown";
import useDialogKeys from "@/components/ui/useDialogKeys";
import PillGlide from "@/components/ui/PillGlide";
import ToggleSquash from "@/components/ui/ToggleSquash";
import IconSwap from "@/components/ui/IconSwap";
import ProgressButton from "@/components/ui/ProgressButton";
import SearchExpand from "@/components/ui/SearchExpand";
import Reveal from "@/components/ui/Reveal";
import LedgerStrip from "@/components/portal/LedgerStrip";
import { formatDate } from "@/lib/utils";
import {
  CalendarOff,
  Check,
  X,
  Send,
  Award,
  FileText,
  Users,
  Plus,
  UploadCloud,
  Download,
} from "lucide-react";

function todayIstIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export default function TeacherPortal() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [institute, setInstitute] = useState(null);
  const [loading, setLoading] = useState(true);
  const [batchesLoading, setBatchesLoading] = useState(true);

  // Batches
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [students, setStudents] = useState([]);
  const batchSeqRef = useRef(0);
  const attSeqRef = useRef(0);
  const marksSeqRef = useRef(0);

  // Active Tab: "attendance" | "marks" | "students"
  const [activeTab, setActiveTab] = useState("attendance");

  // Attendance State
  const [attDate, setAttDate] = useState(() => todayIstIso());
  const [isHoliday, setIsHoliday] = useState(false);
  const [holidayTitle, setHolidayTitle] = useState("");
  const [attendance, setAttendance] = useState({}); // { studentId: "present" | "absent" }
  const [attendanceDirty, setAttendanceDirty] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);
  const [clearingAtt, setClearingAtt] = useState(false);
  const [sendingAlerts, setSendingAlerts] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  // Lock repeat sends per batch/date or assessment for 10 seconds so a teacher
  // cannot spam-send duplicate WhatsApp messages (even after switching tabs).
  const absenceScopeKey = selectedBatchId && attDate ? `attendance:${selectedBatchId}:${attDate}` : null;
  const absenceCooldown = useSendCooldown(10, absenceScopeKey);
  const [alertsProgress, setAlertsProgress] = useState("");
  const [attMessage, setAttMessage] = useState("");
  const [restoredDraft, setRestoredDraft] = useState(false);

  const draftKey = selectedBatchId && attDate ? `att_draft:${selectedBatchId}:${attDate}` : null;

  function saveDraftToStorage(map) {
    if (!draftKey) return;
    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({ attendance: map, updatedAt: Date.now() })
      );
    } catch {
      // ignore storage errors
    }
  }

  function clearDraftFromStorage(batchId = selectedBatchId, date = attDate) {
    if (!batchId || !date) return;
    try {
      window.localStorage.removeItem(`att_draft:${batchId}:${date}`);
    } catch {
      // ignore storage errors
    }
    setRestoredDraft(false);
  }

  function discardLocalDraft() {
    clearDraftFromStorage(selectedBatchId, attDate);
    setAttendanceDirty(false);
    fetchAttendanceForDate(selectedBatchId, attDate);
    toast.info("Discarded local draft");
  }

  // Roll-call & Roster filters
  const [searchQuery, setSearchQuery] = useState("");
  const [absentOnly, setAbsentOnly] = useState(false);

  // Marks State
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [marksState, setMarksState] = useState({}); // { studentId: score }
  const [savingMarks, setSavingMarks] = useState(false);
  const [sendingMarks, setSendingMarks] = useState(false);
  const [creatingAssessment, setCreatingAssessment] = useState(false);
  const marksScopeKey = selectedAssessmentId ? `marks:${selectedAssessmentId}` : null;
  const marksCooldown = useSendCooldown(10, marksScopeKey);
  const [marksProgress, setMarksProgress] = useState("");
  const [marksMessage, setMarksMessage] = useState("");
  const [showNewAssessment, setShowNewAssessment] = useState(false);
  const excelMarksInputRef = useRef(null);
  const [newAssessment, setNewAssessment] = useState(() => ({
    title: "",
    subject: "Maths",
    max_marks: "100",
    date: todayIstIso(),
  }));

  // Report Card Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedStudentForReport, setSelectedStudentForReport] = useState(null);
  const [studentReportData, setStudentReportData] = useState({ stats: null, results: [] });

  useDialogKeys(showNewAssessment, () => setShowNewAssessment(false));

  const fetchTeacherBatches = useCallback(async () => {
    setBatchesLoading(true);
    try {
      const res = await fetch("/api/batches");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to load batches");
        return;
      }
      if (json.data && json.data.length > 0) {
        setBatches(json.data);
        setSelectedBatchId(json.data[0].id);
      } else {
        setBatches([]);
      }
    } catch (err) {
      toast.error(err.message || "Failed to load batches");
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  const fetchAssessmentResults = useCallback(async (assessmentId) => {
    if (!assessmentId) {
      setMarksState({});
      return;
    }
    const seq = ++marksSeqRef.current;
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/results`);
      const json = await res.json().catch(() => ({}));
      if (seq !== marksSeqRef.current) return;
      if (!res.ok) {
        toast.error(json.error || "Failed to load saved marks");
        return;
      }
      const scores = {};
      (json.results || []).forEach((r) => {
        scores[r.student_id] = r.marks_obtained;
      });
      setMarksState(scores);
    } catch (err) {
      if (seq === marksSeqRef.current) toast.error(err.message || "Failed to load saved marks");
    }
  }, []);

  const fetchStudents = useCallback(async (batchId, seq) => {
    try {
      const res = await fetch(`/api/students?batch_id=${batchId}`);
      const json = await res.json().catch(() => ({}));
      if (seq !== batchSeqRef.current) return;
      if (!res.ok) {
        toast.error(json.error || "Failed to load students");
        return;
      }
      if (json.data) {
        setStudents(json.data);
        setAttendance((prev) => {
          const initial = {};
          json.data.forEach((s) => {
            initial[s.id] = prev[s.id] || "present";
          });
          return initial;
        });
      }
    } catch (err) {
      if (seq === batchSeqRef.current) toast.error(err.message || "Failed to load students");
    }
  }, []);

  const fetchAttendanceForDate = useCallback(async (batchId, date) => {
    const seq = ++attSeqRef.current;
    try {
      const res = await fetch(`/api/attendance/sessions?batch_id=${batchId}&date=${date}`);
      const json = await res.json().catch(() => ({}));
      if (seq !== attSeqRef.current) return;
      if (!res.ok) {
        toast.error(json.error || "Failed to load attendance");
        return;
      }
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
      // Restore unsaved offline draft for this batch/date if present.
      let draftRestored = false;
      try {
        const raw = window.localStorage.getItem(`att_draft:${batchId}:${date}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.attendance && typeof parsed.attendance === "object") {
            setAttendance((prev) => ({ ...prev, ...parsed.attendance }));
            setAttendanceDirty(true);
            draftRestored = true;
          }
        }
      } catch {
        // ignore storage errors
      }
      setRestoredDraft(draftRestored);
      if (!draftRestored) {
        setAttendanceDirty(false);
      }
    } catch (err) {
      if (seq === attSeqRef.current) toast.error(err.message || "Failed to load attendance");
    }
  }, []);

  const fetchAssessments = useCallback(
    async (batchId, preferredId = null) => {
      const seq = batchSeqRef.current;
      try {
        const res = await fetch(`/api/assessments?batch_id=${batchId}`);
        const json = await res.json().catch(() => ({}));
        if (seq !== batchSeqRef.current) return;
        if (!res.ok) {
          toast.error(json.error || "Failed to load assessments");
          return;
        }
        const list = json.data || [];
        setAssessments(list);
        if (list.length > 0) {
          const targetId =
            preferredId && list.some((a) => a.id === preferredId) ? preferredId : list[0].id;
          setSelectedAssessmentId(targetId);
          setMarksState({});
          fetchAssessmentResults(targetId);
        } else {
          setSelectedAssessmentId("");
          setMarksState({});
        }
      } catch (err) {
        if (seq === batchSeqRef.current) toast.error(err.message || "Failed to load assessments");
      }
    },
    [fetchAssessmentResults]
  );

  useEffect(() => {
    async function init() {
      try {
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

        const data = await res.json().catch(() => ({}));
        if (data.role === "student") {
          router.replace("/student");
          return;
        }
        setProfile(data.profile);
        setInstitute(data.institute);
        await fetchTeacherBatches();
      } catch (err) {
        toast.error(err.message || "Failed to load teacher portal");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [router, fetchTeacherBatches]);

  // When selected batch changes, reset stale batch state and reload
  useEffect(() => {
    if (!selectedBatchId) return;
    const seq = ++batchSeqRef.current;
    marksSeqRef.current += 1;
    setStudents([]);
    setAttendance({});
    setAttendanceDirty(false);
    setIsHoliday(false);
    setHolidayTitle("");
    setAssessments([]);
    setSelectedAssessmentId("");
    setMarksState({});
    setAttMessage("");
    setMarksMessage("");
    setSearchQuery("");
    setAbsentOnly(false);
    fetchStudents(selectedBatchId, seq);
    fetchAssessments(selectedBatchId);
  }, [selectedBatchId, fetchStudents, fetchAssessments]);

  // When batch or date changes, refresh attendance session for that date
  useEffect(() => {
    if (selectedBatchId && attDate) {
      setAttMessage("");
      fetchAttendanceForDate(selectedBatchId, attDate);
    }
  }, [selectedBatchId, attDate, fetchAttendanceForDate]);

  async function executeClearAttendance() {
    if (!selectedBatchId || !attDate) return;
    setClearingAtt(true);
    try {
      const res = await fetch(
        `/api/attendance/sessions?batch_id=${encodeURIComponent(selectedBatchId)}&date=${encodeURIComponent(attDate)}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setIsHoliday(false);
        setHolidayTitle("");
        setAttendanceDirty(false);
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

  function handleClearAttendance() {
    if (!selectedBatchId || !attDate) return;
    setConfirmDialog({
      title: `Clear attendance for ${formatDate(attDate)}?`,
      description: "Every saved present and absent mark for this date is removed so you can take roll-call again.",
      confirmLabel: "Hold to clear day",
      danger: true,
      holdToConfirm: true,
      onConfirm: executeClearAttendance,
    });
  }

  // --- Attendance Actions ---
  function markAllPresent() {
    const updated = {};
    students.forEach((s) => {
      updated[s.id] = "present";
    });
    setAttendance(updated);
    setAttendanceDirty(true);
    setAbsentOnly(false);
    saveDraftToStorage(updated);
  }

  function toggleAttendance(studentId) {
    setAttendance((prev) => {
      const next = {
        ...prev,
        [studentId]: prev[studentId] === "absent" ? "present" : "absent",
      };
      saveDraftToStorage(next);
      return next;
    });
    setAttendanceDirty(true);
  }

  async function handleSaveAttendance({ promptAlerts = true } = {}) {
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

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.error || "Failed to save attendance";
        setAttMessage(`Failed: ${msg}`);
        throw new Error(msg);
      }

      clearDraftFromStorage(selectedBatchId, attDate);
      setAttendanceDirty(false);
      const savedAbsent = records.filter((r) => r.status === "absent").length;
      setAttMessage(isHoliday ? "Marked as holiday" : "Attendance saved");
      toast.success(isHoliday ? "Date marked as holiday." : "Attendance saved successfully.");
      if (promptAlerts && !isHoliday && savedAbsent > 0 && !absenceCooldown.locked) {
        setConfirmDialog({
          title: "Send WhatsApp absence alerts?",
          description: `${savedAbsent} student${savedAbsent === 1 ? " was" : "s were"} marked absent. Notify their parents on WhatsApp now?`,
          confirmLabel: "Send alerts",
          danger: false,
          holdToConfirm: false,
          onConfirm: executeSendAbsenceAlerts,
        });
      }
      return true;
    } catch (err) {
      setAttMessage(`Error: ${err.message}`);
      throw err;
    } finally {
      setSavingAtt(false);
    }
  }

  async function handleSaveAndSendAttendance() {
    const saved = await handleSaveAttendance({ promptAlerts: false });
    if (!saved || isHoliday) return false;
    const savedAbsent = students.filter((s) => attendance[s.id] === "absent").length;
    if (savedAbsent === 0) return true;
    if (absenceCooldown.locked) {
      toast.info(`Saved. Please wait ${absenceCooldown.remaining}s before sending absence alerts again.`);
      return true;
    }
    return executeSendAbsenceAlerts();
  }

  async function executeSendAbsenceAlerts() {
    if (absenceCooldown.locked) {
      toast.info(`Please wait ${absenceCooldown.remaining}s before sending absence alerts for this batch again.`);
      return false;
    }
    setSendingAlerts(true);
    setAlertsProgress("...");
    let sentOk = false;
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

      if (res.status === 429) {
        const waitSeconds = json.retry_after_seconds || 10;
        absenceCooldown.start(waitSeconds);
        toast.info(json.error || `Please wait ${waitSeconds}s before sending again.`);
        return false;
      }

      if (res.ok && json.success) {
        sentOk = true;
        toast.success(
          `Dispatched absence alerts: ${json.successCount} sent, ${json.failedCount} failed.`
        );
        if (json.stampError) {
          toast.error(
            "Alerts were sent, but the one-time send stamps did not save. Sending again would message those parents twice."
          );
        }
        return true;
      }

      const prefix = json.partial
        ? `Sent ${json.successCount} before stopping: `
        : "Failed to dispatch: ";
      toast.error(`${prefix}${json.error || "Unable to send alerts"}`);
      return false;
    } catch (err) {
      toast.error(err.message || "Unable to send alerts");
      return false;
    } finally {
      setSendingAlerts(false);
      setAlertsProgress("");
      if (sentOk) absenceCooldown.start();
    }
  }

  function handleSendAbsenceAlerts() {
    if (absenceCooldown.locked) {
      toast.info(`Please wait ${absenceCooldown.remaining}s before sending absence alerts for this batch again.`);
      return false;
    }

    const absents = students.filter((s) => attendance[s.id] === "absent");
    if (absents.length === 0) {
      toast.info("No students marked absent.");
      return false;
    }

    if (attendanceDirty) {
      toast.info("Save your latest attendance changes before sending alerts.");
      return false;
    }

    setConfirmDialog({
      title: "Send WhatsApp absence alerts?",
      description: `Send alerts to parents of ${absents.length} absent student${absents.length === 1 ? "" : "s"}.`,
      confirmLabel: "Send alerts",
      danger: false,
      holdToConfirm: false,
      onConfirm: executeSendAbsenceAlerts,
    });
    return false;
  }

  // --- Marks Actions ---
  function handleExcelMarksUpload(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    const curAssessment = assessments.find((a) => a.id === selectedAssessmentId);
    const maxMarks = Number(curAssessment?.max_marks || 100);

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
        let skippedCount = 0;

        rawJson.forEach((row) => {
          const lower = {};
          Object.keys(row).forEach((k) => {
            lower[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = row[k];
          });

          const rollVal = String(lower.roll || lower.rollno || "").trim();
          const nameVal = String(lower.name || lower.studentname || "").toLowerCase().trim();
          const rawScore = lower.marks !== undefined ? lower.marks : lower.score;

          if (rawScore === undefined || rawScore === null || String(rawScore).trim() === "") {
            return;
          }

          const numericScore = Number(rawScore);
          if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > maxMarks) {
            skippedCount += 1;
            return;
          }

          const matchedStudent = students.find((s) => {
            if (rollVal && s.roll_no && String(s.roll_no).trim() === rollVal) return true;
            if (nameVal && s.full_name?.toLowerCase().trim() === nameVal) return true;
            return false;
          });

          if (matchedStudent) {
            newScores[matchedStudent.id] = numericScore;
            matchedCount++;
          }
        });

        setMarksState(newScores);
        if (skippedCount > 0) {
          toast.info(
            `Filled ${matchedCount} scores. Skipped ${skippedCount} blank, non-numeric, or out-of-range rows.`
          );
        } else {
          toast.success(`Auto-filled scores for ${matchedCount} students from Excel`);
        }
      } catch (err) {
        toast.error("Failed to parse marks Excel: " + err.message);
      } finally {
        input.value = "";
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
    if (creatingAssessment) return;
    setCreatingAssessment(true);
    try {
      const maxVal = Number(newAssessment.max_marks);
      if (!Number.isFinite(maxVal) || maxVal <= 0) {
        toast.error("Max marks must be greater than zero.");
        return;
      }
      const res = await fetch("/api/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: selectedBatchId,
          ...newAssessment,
          max_marks: maxVal,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setShowNewAssessment(false);
        setNewAssessment({
          title: "",
          subject: "Maths",
          max_marks: "100",
          date: todayIstIso(),
        });
        await fetchAssessments(selectedBatchId, json.data?.id || null);
        toast.success("Assessment created successfully!");
      } else {
        toast.error(json.error || "Failed to create assessment");
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreatingAssessment(false);
    }
  }

  async function handleSaveMarks() {
    if (!selectedAssessmentId) return false;
    const curAssessment = assessments.find((a) => a.id === selectedAssessmentId);
    const maxMarks = Number(curAssessment?.max_marks || 100);

    const entries = Object.entries(marksState).filter(
      ([, score]) => score !== "" && score !== null && score !== undefined
    );
    if (entries.length === 0) {
      toast.info("Enter at least one student score before saving.");
      return false;
    }

    const results = [];
    for (const [studentId, score] of entries) {
      const num = Number(score);
      if (!Number.isFinite(num) || num < 0 || num > maxMarks) {
        const msg = `Every score must be between 0 and ${maxMarks}.`;
        setMarksMessage(msg);
        toast.error(msg);
        return false;
      }
      results.push({ student_id: studentId, marks_obtained: num });
    }

    setSavingMarks(true);
    setMarksMessage("");

    try {
      const res = await fetch(`/api/assessments/${selectedAssessmentId}/results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results, defer_alerts: true }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.error || "Failed to save marks";
        setMarksMessage(`Failed: ${msg}`);
        throw new Error(msg);
      }

      if (json.alerts?.deferred) {
        setMarksMessage("Marks saved. Sending WhatsApp alerts...");
        toast.success("Marks saved! Sending WhatsApp alerts in the background...");
        void dispatchDeferredMarksAlerts(selectedAssessmentId);
        return true;
      }

      const notified = json.alerts?.successCount || 0;
      if (json.alerts?.code === "COOLDOWN") {
        const waitSeconds = json.alerts.retry_after_seconds || 10;
        marksCooldown.start(waitSeconds);
        setMarksMessage("Marks saved. WhatsApp alerts on cooldown.");
        toast.info(json.alerts.error || `Marks saved. Wait ${waitSeconds}s before resending alerts.`);
      } else if (json.alerts && json.alerts.ok === false) {
        setMarksMessage("Marks saved, WhatsApp alert failed");
        toast.error(`Marks saved, but WhatsApp alerts failed: ${json.alerts.error || "check provider"}`);
      } else {
        if (notified > 0) marksCooldown.start();
        setMarksMessage(
          notified > 0 ? `Marks saved. ${notified} parents notified.` : "Marks saved successfully"
        );
        toast.success(
          notified > 0
            ? `Marks saved. ${notified} parents notified on WhatsApp.`
            : "Marks saved successfully!"
        );
      }
      if (json.alerts?.stampError) {
        toast.error(
          "Marks were sent, but the send stamps did not save. Resending would message those parents twice."
        );
      }
      return true;
    } catch (err) {
      setMarksMessage(`Error: ${err.message}`);
      throw err;
    } finally {
      setSavingMarks(false);
    }
  }

  async function dispatchDeferredMarksAlerts(assessmentId) {
    if (!assessmentId) return;
    setSendingMarks(true);
    setMarksProgress("...");
    try {
      const alertRes = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "marks_update",
          assessment_id: assessmentId,
          resend: false,
        }),
      });
      const alertJson = await alertRes.json().catch(() => ({}));

      if (alertRes.status === 429) {
        const waitSeconds = alertJson.retry_after_seconds || 10;
        marksCooldown.start(waitSeconds);
        setMarksMessage("Marks saved. WhatsApp alerts on cooldown.");
        toast.info(alertJson.error || `Marks saved. Wait ${waitSeconds}s before sending alerts.`);
        return;
      }

      if (alertRes.status === 409 || alertJson.code === "ALREADY_SENT") {
        setMarksMessage("Marks saved. Parents were already notified.");
        return;
      }

      if (alertRes.ok && alertJson.success) {
        const notified = alertJson.successCount || 0;
        if (notified > 0) marksCooldown.start();
        setMarksMessage(
          notified > 0 ? `Marks saved. ${notified} parents notified.` : "Marks saved successfully."
        );
        if (notified > 0) {
          toast.success(`${notified} parents notified on WhatsApp.`);
        }
        if (alertJson.stampError) {
          toast.error(
            "Marks were sent, but the send stamps did not save. Resending would message those parents twice."
          );
        }
        return;
      }

      setMarksMessage("Marks saved, WhatsApp alert failed");
      toast.error(
        `Marks saved, but WhatsApp alerts failed: ${alertJson.error || "check provider"}`
      );
    } catch (err) {
      setMarksMessage("Marks saved, WhatsApp alert failed");
      toast.error(`Marks saved, but WhatsApp alerts failed: ${err.message || "network error"}`);
    } finally {
      setSendingMarks(false);
      setMarksProgress("");
    }
  }

  async function executeSendMarksAlerts() {
    if (!selectedAssessmentId) return false;
    if (marksCooldown.locked) {
      toast.info(`Please wait ${marksCooldown.remaining}s before resending marks for this assessment.`);
      return false;
    }
    setSendingMarks(true);
    setMarksProgress("...");
    let sentOk = false;
    try {
      // Send marks alerts only to students who have not yet been notified for
      // this assessment, preventing accidental duplicate blasts on large batches.
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: "marks_update",
          assessment_id: selectedAssessmentId,
          resend: false,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (res.status === 429) {
        const waitSeconds = json.retry_after_seconds || 10;
        marksCooldown.start(waitSeconds);
        toast.info(json.error || `Please wait ${waitSeconds}s before sending again.`);
        return false;
      }

      if (res.ok && json.success) {
        sentOk = true;
        toast.success(`Dispatched marks: ${json.successCount} sent, ${json.failedCount} failed.`);
        if (json.stampError) {
          toast.error(
            "Marks were sent, but the send stamps did not save. Resending would message those parents twice."
          );
        }
        return true;
      }

      const prefix = json.partial ? `Sent ${json.successCount} before stopping: ` : "Failed: ";
      toast.error(`${prefix}${json.error || "Unable to send marks"}`);
      return false;
    } catch (err) {
      toast.error(err.message || "Unable to send marks");
      return false;
    } finally {
      setSendingMarks(false);
      setMarksProgress("");
      if (sentOk) marksCooldown.start();
    }
  }

  function handleSendMarksAlerts() {
    if (!selectedAssessmentId) {
      toast.info("Select an assessment first.");
      return false;
    }
    if (marksCooldown.locked) {
      toast.info(`Please wait ${marksCooldown.remaining}s before resending marks for this assessment.`);
      return false;
    }

    setConfirmDialog({
      title: "Resend WhatsApp marks updates?",
      description: "Send the latest marks for this assessment to every scored student's parent on WhatsApp.",
      confirmLabel: "Resend marks",
      danger: false,
      holdToConfirm: false,
      onConfirm: executeSendMarksAlerts,
    });
    return false;
  }

  // --- Report Card View ---
  async function openReportCard(student) {
    setSelectedStudentForReport(student);
    try {
      const res = await fetch(`/api/student/profile?student_id=${encodeURIComponent(student.id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load student report card");
      }
      setStudentReportData({
        stats: {
          total: json.attendance?.total ?? 0,
          holidays: json.attendance?.holidays ?? 0,
          present: json.attendance?.present ?? 0,
        },
        results: json.assessments || [],
      });
      setReportModalOpen(true);
    } catch (err) {
      toast.error(err.message || "Failed to load student report card");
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

  if (loading || batchesLoading) {
    return <PortalSkeleton label="Loading faculty clipboard" tiles={3} rows={6} sidebar={false} />;
  }

  const currentBatch = batches.find((b) => b.id === selectedBatchId);
  const tabItems = [
    { value: "attendance", label: "Roll-Call" },
    { value: "marks", label: "Marks" },
    { value: "students", label: "Roster" },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-deep text-light">
      <Navbar profile={profile} institute={institute} fullWidth />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1100px] flex-1 px-5 pb-24 pt-6 sm:px-8 lg:px-12 lg:pb-12"
      >
        <PageHeader
          eyebrow="Faculty"
          title={
            profile?.full_name
              ? `${String(profile.full_name).split(" ")[0]}'s classroom`
              : "Classroom register"
          }
          sentence={
            currentBatch
              ? `${currentBatch.name} · ${formatDate(attDate)}`
              : "No batch selected"
          }
        />

        {batches.length === 0 ? (
          <section className="mt-10 border-y border-light/10 py-12 sm:py-16">
            <h2 className="text-[32px] font-extrabold leading-[1.05] tracking-[-0.03em] text-light sm:text-[48px]">
              No batches assigned.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-light-muted sm:text-base">
              Ask your institute director to assign your batch schedule. Roll-call,
              marks, and the roster appear here after that.
            </p>
          </section>
        ) : (
          <>
            {/* Session context bar */}
            <section
              aria-label="Classroom session context"
              className="mt-7 grid grid-cols-1 gap-x-4 gap-y-4 border-y border-light/10 py-5 sm:grid-cols-12 sm:items-start"
            >
              <div className="sm:col-span-5">
                <label
                  htmlFor="teacher-batch-select"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                >
                  Batch
                </label>
                <select
                  id="teacher-batch-select"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="field"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.academic_year || "2026-2027"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="teacher-session-date"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                >
                  Date
                </label>
                <input
                  id="teacher-session-date"
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="field tnum"
                />
              </div>

              <div className="sm:col-span-3">
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                  Session
                </span>
                <ToggleSquash
                  checked={isHoliday}
                  onChange={() => setIsHoliday((prev) => !prev)}
                  label="Holiday / No class"
                  className="min-h-[48px]"
                />
              </div>
            </section>

            {isHoliday && (
              <Reveal className="mt-4">
                <label
                  htmlFor="holiday-title-input"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                >
                  Holiday note
                </label>
                <input
                  id="holiday-title-input"
                  type="text"
                  value={holidayTitle}
                  onChange={(e) => setHolidayTitle(e.target.value)}
                  placeholder="e.g. Festival holiday or scheduled break"
                  className="field sm:max-w-md"
                />
              </Reveal>
            )}

            <div className="mt-6">
              <PillGlide
                items={tabItems}
                value={activeTab}
                onChange={setActiveTab}
                ariaLabel="Faculty clipboard modes"
                equal={false}
              />
            </div>

            {/* TAB 1: ROLL-CALL */}
            {activeTab === "attendance" && (
              <section
                role="tabpanel"
                aria-label="Roll-call attendance"
                className="mt-5 space-y-4 fade-in"
              >
                {isHoliday ? (
                  <div className="border-y border-light/10 py-10 sm:py-14">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                      No class
                    </p>
                    <h2 className="mt-2 text-[44px] font-extrabold leading-none tracking-[-0.03em] text-light sm:text-[56px]">
                      Holiday
                    </h2>
                    <p className="mt-4 max-w-lg text-sm leading-relaxed text-light-muted sm:text-base">
                      {holidayTitle || "This date is marked as a holiday."}{" "}
                      It is left out of the attendance percentage. Save below to record it.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-3 border-b border-light/10 pb-4 lg:flex-row lg:items-center lg:justify-between">
                      <p className="tnum text-sm text-light-muted">
                        <span
                          className={
                            absentCount > 0
                              ? "font-semibold text-danger"
                              : "font-semibold text-light"
                          }
                        >
                          {absentCount} absent
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-light">
                          {presentCount} present
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <SearchExpand
                          label="Search roster"
                          placeholder="Student name or roll number"
                          query={searchQuery}
                          onQueryChange={setSearchQuery}
                          hotkey={false}
                        />
                        <ToggleSquash
                          checked={absentOnly}
                          onChange={() => setAbsentOnly((prev) => !prev)}
                          label="Absent only"
                        />
                        <button
                          type="button"
                          onClick={markAllPresent}
                          disabled={students.length === 0 || absentCount === 0}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-light/15 bg-surface-1 px-4 text-[13px] font-semibold text-light hover:bg-surface-2 disabled:opacity-40"
                        >
                          Mark all present
                        </button>
                        <button
                          type="button"
                          onClick={handleClearAttendance}
                          disabled={clearingAtt || !selectedBatchId}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-light/15 px-3.5 text-[13px] font-semibold text-light-muted hover:bg-surface-2 hover:text-light disabled:opacity-45"
                          title="Delete the saved session for this date and take it again"
                        >
                          {clearingAtt ? "Clearing..." : "Clear saved day"}
                        </button>
                      </div>
                    </div>

                    {students.length === 0 ? (
                      <div className="border-b border-light/10 py-12 text-center">
                        <h2 className="text-[28px] font-extrabold tracking-[-0.02em] text-light">
                          No students yet.
                        </h2>
                        <p className="mt-2 text-sm text-light-muted">
                          Ask the director to add students to this batch.
                        </p>
                      </div>
                    ) : filteredRollCallStudents.length === 0 ? (
                      <div className="border-b border-light/10 py-10 text-center">
                        <p className="text-sm text-light-muted">
                          No students match the current filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            setAbsentOnly(false);
                          }}
                          className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-md border border-light/15 px-4 text-xs font-semibold text-light hover:bg-surface-2"
                        >
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      <ul
                        className="divide-y divide-light/10 border-y border-light/10"
                        role="list"
                        aria-label="Student roll-call list"
                      >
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
                                className={`flex min-h-[56px] w-full items-center justify-between gap-3 border-l-2 px-3 text-left sm:px-4 ${
                                  isAbsent
                                    ? "border-l-danger/70 bg-danger/[0.07] hover:bg-danger/10"
                                    : "border-l-transparent hover:bg-surface-2"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-3">
                                  <span className="tnum w-12 shrink-0 text-[13px] text-light-muted">
                                    {s.roll_no ? `#${s.roll_no}` : "-"}
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block truncate text-[15px] font-semibold text-light">
                                      {s.full_name}
                                    </span>
                                    <span className="tnum block truncate text-xs text-light-muted">
                                      {s.guardian_phone}
                                    </span>
                                  </span>
                                </span>

                                <span
                                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                                    isAbsent
                                      ? "border-danger/40 text-danger"
                                      : "border-light/15 text-light"
                                  }`}
                                >
                                  <IconSwap
                                    first={Check}
                                    second={X}
                                    active={isAbsent}
                                    size={14}
                                  />
                                  <span>{isAbsent ? "Absent" : "Present"}</span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}

                {/* Sticky bottom action bar */}
                <div
                  className="sticky bottom-0 z-20 -mx-5 border-t border-light/10 bg-deep px-5 pt-3 sm:mx-0 sm:rounded-[12px] sm:border"
                  style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                      {isHoliday ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-muted">
                          <CalendarOff className="h-4 w-4" aria-hidden="true" />
                          <span>Holiday session</span>
                        </span>
                      ) : (
                        <span className="tnum text-[13px] font-semibold text-light-muted">
                          {presentCount} present · {absentCount} absent
                        </span>
                      )}
                      {restoredDraft && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                          <span>Restored unsaved local draft</span>
                          <button
                            type="button"
                            onClick={discardLocalDraft}
                            className="underline underline-offset-2 hover:text-light"
                          >
                            Discard
                          </button>
                        </span>
                      )}
                      {attMessage && (
                        <span
                          role="status"
                          className={`text-xs font-semibold ${
                            attMessage.startsWith("Failed") || attMessage.startsWith("Error")
                              ? "text-danger"
                              : "text-accent"
                          }`}
                        >
                          {attMessage}
                        </span>
                      )}
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                      {!isHoliday && !attendanceDirty && absentCount > 0 && (
                        <ProgressButton
                          type="button"
                          variant="secondary"
                          icon={Send}
                          className="flex-1 sm:flex-initial"
                          onClick={() => handleSendAbsenceAlerts()}
                          onError={(err) => toast.error(err.message)}
                          loading={sendingAlerts}
                          loadingLabel={alertsProgress ? `Sending ${alertsProgress}` : "Sending"}
                          successLabel="Sent"
                          disabled={
                            sendingAlerts || absenceCooldown.locked || absentCount === 0
                          }
                          title={
                            absenceCooldown.locked
                              ? `Wait ${absenceCooldown.remaining}s before sending again`
                              : "Send absence alerts to the parents of absent students"
                          }
                        >
                          <span className="truncate">
                            {absenceCooldown.locked
                              ? `Wait ${absenceCooldown.remaining}s`
                              : "Send alerts"}
                          </span>
                        </ProgressButton>
                      )}

                      <ProgressButton
                        type="button"
                        variant={!isHoliday && absentCount > 0 && !absenceCooldown.locked ? "secondary" : "primary"}
                        icon={Check}
                        className="flex-1 sm:flex-initial"
                        onClick={() => handleSaveAttendance({ promptAlerts: false })}
                        onError={(err) => toast.error(err.message)}
                        loading={savingAtt && !sendingAlerts}
                        loadingLabel="Saving"
                        successLabel="Saved"
                        disabled={savingAtt || sendingAlerts || batches.length === 0}
                      >
                        <span>
                          {isHoliday
                            ? "Save holiday"
                            : absentCount > 0 && !absenceCooldown.locked
                            ? "Save only"
                            : "Save attendance"}
                        </span>
                      </ProgressButton>

                      {!isHoliday && absentCount > 0 && !absenceCooldown.locked && (
                        <ProgressButton
                          type="button"
                          icon={Send}
                          className="w-full sm:w-auto"
                          onClick={handleSaveAndSendAttendance}
                          onError={(err) => toast.error(err.message)}
                          loading={savingAtt || sendingAlerts}
                          loadingLabel={sendingAlerts ? "Sending alerts" : "Saving"}
                          successLabel="Saved & sent"
                          disabled={savingAtt || sendingAlerts || batches.length === 0}
                        >
                          <span>Save &amp; Send Alerts ({absentCount})</span>
                        </ProgressButton>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* TAB 2: MARKS */}
            {activeTab === "marks" && (
              <section
                role="tabpanel"
                aria-label="Marks and assessment scoring"
                className="mt-5 space-y-5 fade-in"
              >
                <div className="flex flex-col gap-3 border-b border-light/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
                  <div className="min-w-0 flex-1 lg:max-w-md">
                    <label
                      htmlFor="assessment-select"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                    >
                      Assessment
                    </label>
                    <select
                      id="assessment-select"
                      value={selectedAssessmentId}
                      onChange={(e) => {
                        setSelectedAssessmentId(e.target.value);
                        setMarksState({});
                        setMarksMessage("");
                        fetchAssessmentResults(e.target.value);
                      }}
                      className="field font-medium"
                    >
                      {assessments.length === 0 ? (
                        <option value="">No assessments yet</option>
                      ) : (
                        assessments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} ({a.subject} | Max: {a.max_marks})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => excelMarksInputRef.current?.click()}
                      disabled={!selectedAssessmentId}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 px-3.5 text-xs font-semibold text-light hover:bg-surface-2 disabled:opacity-45"
                    >
                      <UploadCloud className="h-4 w-4" aria-hidden="true" />
                      <span>Import Excel</span>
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
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-light/15 px-3.5 text-xs font-semibold text-light hover:bg-surface-2 disabled:opacity-45"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Export Excel</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowNewAssessment(true)}
                      disabled={batches.length === 0}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-md bg-light px-4 text-sm font-semibold text-deep hover:bg-light/90 disabled:opacity-45"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>New assessment</span>
                    </button>
                  </div>
                </div>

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
                        <LedgerStrip
                          items={[
                            {
                              label: "Class average",
                              value: (
                                <>
                                  {avgScore}{" "}
                                  <span className="text-base font-semibold text-light-muted">
                                    / {curAssessment?.max_marks}
                                  </span>
                                </>
                              ),
                            },
                            { label: "Highest score", value: maxScore },
                            { label: "Lowest score", value: minScore, tone: "muted" },
                            { label: "Pass rate (35%+)", value: `${passRate}%` },
                          ]}
                        />

                        <div className="border-y border-light/10 md:hidden">
                          {students.map((s) => {
                            const maxMarks = curAssessment?.max_marks || 100;
                            return (
                              <div
                                key={s.id}
                                className="flex min-h-[60px] items-center justify-between gap-3 border-b border-light/10 py-2 last:border-b-0"
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-semibold text-light">
                                    {s.full_name}
                                  </div>
                                  <div className="tnum mt-0.5 text-[11px] text-light-muted">
                                    Roll {s.roll_no ? `#${s.roll_no}` : "-"} · out of {maxMarks}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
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
                                    className="field tnum w-20 px-2 text-center font-semibold"
                                  />
                                  <span className="tnum text-xs text-light-muted">/ {maxMarks}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="hidden border-y border-light/10 md:block">
                          <table className="w-full text-left text-sm">
                            <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                              <tr className="border-b border-light/10">
                                <th className="py-2.5 pr-4 font-semibold">Roll</th>
                                <th className="py-2.5 pr-4 font-semibold">Student</th>
                                <th className="py-2.5 pl-4 text-right font-semibold">
                                  Marks obtained
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-light/10">
                              {students.map((s) => {
                                const maxMarks = curAssessment?.max_marks || 100;
                                return (
                                  <tr key={s.id} className="h-[52px] hover:bg-surface-2">
                                    <td className="tnum py-1 pr-4 text-xs text-light-muted">
                                      {s.roll_no || "-"}
                                    </td>
                                    <td className="py-1 pr-4 font-semibold text-light">
                                      {s.full_name}
                                    </td>
                                    <td className="py-1 pl-4 text-right">
                                      <span className="inline-flex items-center justify-end gap-2">
                                        <input
                                          type="number"
                                          min="0"
                                          max={maxMarks}
                                          aria-label={`Marks for ${s.full_name} out of ${maxMarks}`}
                                          value={marksState[s.id] ?? ""}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setMarksState((prev) => ({
                                              ...prev,
                                              [s.id]: val,
                                            }));
                                          }}
                                          placeholder="0"
                                          className="field tnum w-20 px-2 text-right font-semibold"
                                        />
                                        <span className="tnum w-12 text-xs text-light-muted">
                                          / {maxMarks}
                                        </span>
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="sticky bottom-0 z-20 -mx-5 flex flex-col gap-3 border-t border-light/10 bg-deep px-5 py-3 sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:rounded-[10px] sm:border">
                          <span
                            role="status"
                            className={`text-xs font-semibold ${
                              marksMessage.startsWith("Failed") ||
                              marksMessage.startsWith("Error")
                                ? "text-danger"
                                : "text-accent"
                            }`}
                          >
                            {marksMessage}
                          </span>
                          <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
                            <ProgressButton
                              type="button"
                              variant="secondary"
                              icon={Send}
                              onClick={() => handleSendMarksAlerts()}
                              onError={(err) => toast.error(err.message)}
                              loading={sendingMarks}
                              loadingLabel={marksProgress ? `Sending ${marksProgress}` : "Sending"}
                              successLabel="Sent"
                              disabled={sendingMarks || marksCooldown.locked}
                              title={
                                marksCooldown.locked
                                  ? `Wait ${marksCooldown.remaining}s before sending again`
                                  : "Resend marks updates to scored students (saving scores already notifies newly scored students)"
                              }
                            >
                              <span>
                                {marksCooldown.locked
                                  ? `Wait ${marksCooldown.remaining}s`
                                  : "Resend WhatsApp marks"}
                              </span>
                            </ProgressButton>
                            <ProgressButton
                              type="button"
                              icon={Check}
                              onClick={handleSaveMarks}
                              onError={(err) => toast.error(err.message)}
                              loading={savingMarks}
                              loadingLabel="Saving"
                              successLabel="Saved"
                              disabled={savingMarks}
                            >
                              <span>Save scores</span>
                            </ProgressButton>
                          </div>
                        </div>
                      </>
                    );
                  })()
                ) : (
                  <div className="border-y border-light/10 py-12 text-center">
                    <Award className="mx-auto h-6 w-6 text-light-subtle" aria-hidden="true" />
                    <h2 className="mt-3 text-[28px] font-extrabold tracking-[-0.02em] text-light">
                      No assessments yet.
                    </h2>
                    <p className="mt-2 text-sm text-light-muted">
                      Use New assessment to add the first test for this batch.
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: ROSTER */}
            {activeTab === "students" && (
              <section
                role="tabpanel"
                aria-label="Batch roster"
                className="mt-5 space-y-4 fade-in"
              >
                <div className="flex flex-col gap-3 border-b border-light/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="tnum inline-flex items-center gap-2 text-sm text-light-muted">
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span className="font-semibold text-light">{students.length}</span> students
                    in this batch
                  </p>
                  <SearchExpand
                    label="Search roster"
                    placeholder="Student name or roll number"
                    query={searchQuery}
                    onQueryChange={setSearchQuery}
                    hotkey={false}
                  />
                </div>

                {filteredRosterStudents.length === 0 ? (
                  <div className="border-b border-light/10 py-12 text-center">
                    <h2 className="text-[28px] font-extrabold tracking-[-0.02em] text-light">
                      No students found.
                    </h2>
                    <p className="mt-2 text-sm text-light-muted">
                      Clear the search or ask the director to add students to this batch.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-light/10 border-y border-light/10 md:hidden">
                      {filteredRosterStudents.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[15px] font-semibold text-light">
                              {s.full_name}
                            </div>
                            <div className="tnum mt-0.5 truncate text-[11px] text-light-muted">
                              {s.roll_no ? `#${s.roll_no} · ` : ""}
                              {s.guardian_name ? `${s.guardian_name} · ` : ""}
                              {s.guardian_phone}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openReportCard(s)}
                            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border border-light/15 px-3 text-xs font-semibold text-light hover:bg-surface-2"
                          >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                            <span>Report card</span>
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="hidden border-y border-light/10 md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted">
                          <tr className="border-b border-light/10">
                            <th className="py-2.5 pr-4 font-semibold">Roll</th>
                            <th className="py-2.5 pr-4 font-semibold">Student</th>
                            <th className="py-2.5 pr-4 font-semibold">Parent</th>
                            <th className="py-2.5 pl-4 text-right font-semibold">Report card</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light/10">
                          {filteredRosterStudents.map((s) => (
                            <tr key={s.id} className="h-[56px] hover:bg-surface-2">
                              <td className="tnum py-1 pr-4 text-xs text-light-muted">
                                {s.roll_no || "-"}
                              </td>
                              <td className="py-1 pr-4 font-semibold text-light">
                                {s.full_name}
                              </td>
                              <td className="py-1 pr-4">
                                <div className="text-xs font-medium text-light">
                                  {s.guardian_name || "-"}
                                </div>
                                <div className="tnum text-[11px] text-light-muted">
                                  {s.guardian_phone || "-"}
                                </div>
                              </td>
                              <td className="py-1 pl-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openReportCard(s)}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-light/15 px-3 text-xs font-semibold text-light hover:bg-surface-2"
                                >
                                  <FileText className="h-4 w-4" aria-hidden="true" />
                                  <span>Preview report card</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Modal: New Assessment */}
      {showNewAssessment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-deep/80 p-4 modal-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-assessment-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewAssessment(false);
          }}
        >
          <div className="w-full max-w-md rounded-[10px] border border-light/15 bg-surface-1 p-5 shadow-modal sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="new-assessment-modal-title"
                  className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-light"
                >
                  New assessment
                </h2>
                <p className="mt-1 text-sm text-light-muted">
                  Scores stay private until you save them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewAssessment(false)}
                aria-label="Close modal"
                className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-light-muted hover:bg-surface-2 hover:text-light"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateAssessment} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="new-assessment-title"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                >
                  Test title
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
                  className="field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-assessment-subject"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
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
                    className="field"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-assessment-max"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                  >
                    Max marks
                  </label>
                  <input
                    id="new-assessment-max"
                    type="number"
                    min="1"
                    required
                    value={newAssessment.max_marks}
                    onChange={(e) =>
                      setNewAssessment({ ...newAssessment, max_marks: e.target.value })
                    }
                    className="field tnum"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="new-assessment-date"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-light-muted"
                >
                  Test date
                </label>
                <input
                  id="new-assessment-date"
                  type="date"
                  required
                  value={newAssessment.date}
                  onChange={(e) =>
                    setNewAssessment({ ...newAssessment, date: e.target.value })
                  }
                  className="field tnum"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewAssessment(false)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md border border-light/15 px-4 text-sm font-semibold text-light hover:bg-surface-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAssessment}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-md bg-light px-4 text-sm font-semibold text-deep hover:bg-light/90 disabled:opacity-50"
                >
                  {creatingAssessment ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Card Modal */}
      <ReportCardModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        student={selectedStudentForReport}
        institute={institute}
        attendanceStats={studentReportData.stats}
        assessmentResults={studentReportData.results}
      />

      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ""}
        description={confirmDialog?.description || ""}
        confirmLabel={confirmDialog?.confirmLabel || "Confirm"}
        danger={Boolean(confirmDialog?.danger)}
        holdToConfirm={Boolean(confirmDialog?.holdToConfirm)}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog?.onConfirm || confirmBusy) return;
          const action = confirmDialog.onConfirm;
          setConfirmBusy(true);
          try {
            await action();
            setConfirmDialog(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}
