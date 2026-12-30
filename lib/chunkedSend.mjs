// Client-side chunked WhatsApp dispatch helper.
// Vercel Hobby enforces a strict 10-second serverless function timeout.
// Splitting large batches into chunks of 40 recipients keeps every API request
// around 2-4 seconds (4 parallel sub-batches of 10), even with retries.

export const SAFE_SEND_CHUNK_SIZE = 40;

/**
 * Splits an array into sequential fixed-size chunks.
 * @template T
 * @param {T[]} items
 * @param {number} [chunkSize]
 * @returns {T[][]}
 */
export function splitIntoChunks(items, chunkSize = SAFE_SEND_CHUNK_SIZE) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const size = Math.max(1, Math.floor(chunkSize) || SAFE_SEND_CHUNK_SIZE);
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Dispatches WhatsApp template messages across sequential safe-sized chunks so
 * large cohorts (200-500+ students) complete without hitting Vercel Hobby's
 * 10-second function execution limit.
 *
 * @param {object} options
 * @param {string} options.templateKey
 * @param {Array<object>} options.recipients
 * @param {object} [options.extraBody]
 * @param {number} [options.chunkSize]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {(progress: { processed: number, total: number, successCount: number, failedCount: number, chunkIndex: number, totalChunks: number }) => void} [options.onProgress]
 */
export async function sendMessagesInChunks({
  templateKey,
  recipients,
  extraBody = {},
  chunkSize = SAFE_SEND_CHUNK_SIZE,
  fetchImpl = fetch,
  onProgress,
}) {
  if (!templateKey || !Array.isArray(recipients) || recipients.length === 0) {
    return {
      success: false,
      error: "template_key and non-empty recipients array are required",
      total: 0,
      successCount: 0,
      failedCount: 0,
      jobIds: [],
      results: [],
    };
  }

  const chunks = splitIntoChunks(recipients, chunkSize);
  let jobId = null;
  let successCount = 0;
  let queuedCount = 0;
  let failedCount = 0;
  let processed = 0;
  let usedThisMonth;
  let effectiveLimit;
  const jobIds = [];
  const results = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const isFinalChunk = i === chunks.length - 1;

    const res = await fetchImpl("/api/messages/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...extraBody,
        template_key: templateKey,
        recipients: chunk,
        total_recipients: recipients.length,
        is_final_chunk: isFinalChunk,
        ...(jobId ? { job_id: jobId } : {}),
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        partial: processed > 0,
        error: json.error || `Chunk ${i + 1}/${chunks.length} failed (HTTP ${res.status})`,
        code: json.code,
        job_id: jobId,
        jobIds,
        total: recipients.length,
        processed,
        successCount,
        failedCount,
        usedThisMonth,
        effectiveLimit,
        results,
      };
    }

    if (json.job_id) {
      jobId = json.job_id;
      if (!jobIds.includes(json.job_id)) jobIds.push(json.job_id);
    }

    queuedCount += json.queuedCount || 0;
    successCount += json.successCount || 0;
    failedCount += json.failedCount || 0;
    processed += chunk.length;
    if (json.usedThisMonth !== undefined) usedThisMonth = json.usedThisMonth;
    if (json.effectiveLimit !== undefined) effectiveLimit = json.effectiveLimit;
    if (Array.isArray(json.results)) results.push(...json.results);

    if (onProgress) {
      onProgress({
        processed,
        total: recipients.length,
        successCount,
        failedCount,
        chunkIndex: i + 1,
        totalChunks: chunks.length,
      });
    }
  }

  return {
    success: true,
    job_id: jobId,
    jobIds,
    queuedCount,
    total: recipients.length,
    processed,
    successCount,
    failedCount,
    usedThisMonth,
    effectiveLimit,
    results,
  };
}
