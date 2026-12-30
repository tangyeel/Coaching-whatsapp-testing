"use client";
import SearchExpand from "@/components/ui/SearchExpand";
import { FileText, Users } from "lucide-react";

export default function BatchRoster({
  students, searchQuery, setSearchQuery, filteredRosterStudents,
  openReportCard,
}) {
  return (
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
  );
}
