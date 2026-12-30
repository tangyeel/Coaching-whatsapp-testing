"use client";
import { toast } from "@/components/Toast";
import ToggleSquash from "@/components/ui/ToggleSquash";
import IconSwap from "@/components/ui/IconSwap";
import ProgressButton from "@/components/ui/ProgressButton";
import SearchExpand from "@/components/ui/SearchExpand";
import { CalendarOff, Check, X, Send } from "lucide-react";

export default function RollCall({
  isHoliday, holidayTitle, absentCount, presentCount,
  searchQuery, setSearchQuery, absentOnly, setAbsentOnly,
  markAllPresent, students, handleClearAttendance, clearingAtt,
  selectedBatchId, filteredRollCallStudents, attendance, toggleAttendance,
  restoredDraft, discardLocalDraft, attMessage, attendanceDirty,
  handleSendAbsenceAlerts, sendingAlerts, alertsProgress, absenceCooldown,
  handleSaveAttendance, savingAtt, batches, handleSaveAndSendAttendance,
}) {
  return (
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
  );
}
