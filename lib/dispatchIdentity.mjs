export function dispatchKey({ instituteId, jobId, source, item, phone }) {
  if (source?.originalId) return "retry:" + source.originalId;
  if (!source) return [jobId, item.student_id || item.id || "-", item.ref || "-", phone].join(":");
  return [instituteId, source.kind, source.id || item.ref, item.student_id, source.revision || "initial"].join(":");
}

export function uncertainDelivery(error) {
  const status = Number(error.status);
  return !(status >= 400 && status < 500 && status !== 408);
}
