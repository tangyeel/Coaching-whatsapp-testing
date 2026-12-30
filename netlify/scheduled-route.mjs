export async function runScheduledRoute(name, env=process.env, send=fetch) {
  const origin=env.NEXT_PUBLIC_APP_URL || env.URL;
  if (!origin || !env.CRON_SECRET) throw new Error("Scheduled job configuration is missing");
  const url=new URL(`/api/cron/${name}`,origin);
  if (url.protocol!=="https:") throw new Error("Scheduled job requires HTTPS");
  const response=await send(url,{headers:{Authorization:`Bearer ${env.CRON_SECRET}`},redirect:"manual"});
  if (!response.ok) throw new Error(`Scheduled job ${name} failed with HTTP ${response.status}`);
}
