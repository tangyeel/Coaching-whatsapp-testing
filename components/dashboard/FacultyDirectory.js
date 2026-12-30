"use client";
import PageHeader from "@/components/ui/PageHeader";
import { Plus, Link2, MessageCircle } from "lucide-react";

export default function FacultyDirectory({
  setShowNewTeacherModal, teachers, handleToggleTeacherActive, togglingTeacherId,
  generatingTeacherLinkId, handleCopyTeacherInviteLink,
}) {
  return (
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
  );
}
