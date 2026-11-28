import test from "node:test";
import assert from "node:assert/strict";

import {
  SAFE_SEND_CHUNK_SIZE,
  splitIntoChunks,
  sendMessagesInChunks,
} from "../lib/chunkedSend.mjs";

test("splitIntoChunks slices recipients cleanly without dropping items", () => {
  const items = Array.from({ length: 95 }, (_, idx) => ({ id: idx + 1 }));
  const chunks = splitIntoChunks(items, SAFE_SEND_CHUNK_SIZE);

  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 40);
  assert.equal(chunks[1].length, 40);
  assert.equal(chunks[2].length, 15);
  assert.deepEqual(chunks.flat(), items);
});

test("splitIntoChunks returns empty array for empty or invalid input", () => {
  assert.deepEqual(splitIntoChunks([]), []);
  assert.deepEqual(splitIntoChunks(null), []);
});

test("sendMessagesInChunks forwards job_id, total_recipients, and is_final_chunk", async () => {
  const recipients = Array.from({ length: 85 }, (_, i) => ({
    student_id: `s-${i + 1}`,
    guardian_phone: `9876543${String(i).padStart(3, "0")}`,
  }));

  const seenBodies = [];
  const fakeFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    seenBodies.push(body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        job_id: "job-123",
        successCount: body.recipients.length - 1,
        failedCount: 1,
        usedThisMonth: seenBodies.reduce((acc, b) => acc + b.recipients.length, 0),
        effectiveLimit: 500,
        results: body.recipients.map((r) => ({ phone: r.guardian_phone, success: true })),
      }),
    };
  };

  const progressUpdates = [];
  const res = await sendMessagesInChunks({
    templateKey: "marks_update",
    recipients,
    fetchImpl: fakeFetch,
    onProgress: (p) => progressUpdates.push(p),
  });

  assert.equal(res.success, true);
  assert.equal(seenBodies.length, 3);
  assert.equal(seenBodies[0].job_id, undefined);
  assert.equal(seenBodies[0].total_recipients, 85);
  assert.equal(seenBodies[0].is_final_chunk, false);

  assert.equal(seenBodies[1].job_id, "job-123");
  assert.equal(seenBodies[1].is_final_chunk, false);

  assert.equal(seenBodies[2].job_id, "job-123");
  assert.equal(seenBodies[2].is_final_chunk, true);

  assert.equal(res.job_id, "job-123");
  assert.equal(res.total, 85);
  assert.equal(res.successCount, 82);
  assert.equal(res.failedCount, 3);
  assert.equal(progressUpdates.length, 3);
  assert.equal(progressUpdates[2].processed, 85);
});

test("sendMessagesInChunks stops cleanly and reports partial counts on error", async () => {
  const recipients = Array.from({ length: 50 }, (_, i) => ({
    student_id: `s-${i}`,
    guardian_phone: `98765400${String(i).padStart(2, "0")}`,
  }));

  let calls = 0;
  const fakeFetch = async (_url, init) => {
    calls++;
    const body = JSON.parse(init.body);
    if (calls === 1) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          job_id: "job-partial",
          successCount: body.recipients.length,
          failedCount: 0,
        }),
      };
    }
    return {
      ok: false,
      status: 403,
      json: async () => ({
        success: false,
        code: "QUOTA_EXCEEDED",
        error: "Quota reached",
      }),
    };
  };

  const res = await sendMessagesInChunks({
    templateKey: "attendance_absent",
    recipients,
    fetchImpl: fakeFetch,
  });

  assert.equal(res.success, false);
  assert.equal(res.partial, true);
  assert.equal(res.successCount, 40);
  assert.equal(res.code, "QUOTA_EXCEEDED");
});
