import { computeCycleRollover } from "./quota.mjs";
import { computeTrialState } from "./trial.mjs";

const academic = /^\/api\/(attendance\/sessions|assessments(?:\/[^/]+\/results)?|messages\/send)$/;
const teacherReads = new Set(["/api/students", "/api/batches", "/api/analytics/attendance", "/api/messages/history"]);

export function routeDenied(profile, method, path, now = new Date()) {
  const {role, institutes: org} = profile;
  if (role === "global_admin") return false;
  if (!["student","teacher","institute_admin","accountant","receptionist"].includes(role)) return true;
  if (path === "/api/auth/profile" || path === "/api/auth/password") return false;
  if (role === "student") return method !== "GET" || path !== "/api/student/profile";
  if (role === "institute_admin" && path === "/api/quota/request") return false;
  const readOnly = ["paused","stopped"].includes(org.billing_status) ||
    computeTrialState(org, now).expired || computeCycleRollover(org, now).ended;
  if (readOnly && (method !== "GET" || role !== "institute_admin")) return true;
  if (role==="accountant") return !(
    (method==="GET" && ["/api/staff/workspace","/api/fees/export","/api/fees/payments"].includes(path)) ||
    (method==="POST" && path==="/api/fees/payments"));
  if (role==="receptionist") return !(
    (method==="GET" && path==="/api/staff/workspace") ||
    (["GET","PATCH"].includes(method) && path==="/api/admissions") ||
    (method==="POST" && /^\/api\/admissions\/[^/]+\/convert$/.test(path)));
  if (method === "GET" && path === "/api/student/profile") return false;
  if (role === "teacher") return !(academic.test(path) || (method === "GET" && teacherReads.has(path)));
  if (path.startsWith("/api/admin/")) {
    return !(path === "/api/admin/audit" && method === "GET" ||
      path === "/api/admin/institutes" && method === "PATCH");
  }
  return path.startsWith("/api/demo-requests");
}
