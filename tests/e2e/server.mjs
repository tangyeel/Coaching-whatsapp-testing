import http from "node:http";
import next from "next";

// Only local fixtures. No Supabase, email or WhatsApp connection.
process.env.NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:3210";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY="fixture";
process.env.SUPABASE_SERVICE_ROLE_KEY="fixture";
process.env.NEXT_TELEMETRY_DISABLED="1";
function auth(req,res){
  res.setHeader("Content-Type","application/json");
  res.end(JSON.stringify({id:"fixture",role:"authenticated",email:"sample@example.invalid"}));
}
const app=next({dev:true,hostname:"127.0.0.1",port:3210});
await app.prepare();
const handle=app.getRequestHandler();
http.createServer((req,res)=>req.url.startsWith("/auth/v1/")?auth(req,res):handle(req,res)).listen(3210,"127.0.0.1");
