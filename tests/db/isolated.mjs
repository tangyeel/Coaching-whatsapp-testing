import {execFileSync} from "node:child_process";
import {rmSync,mkdtempSync,readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createServer} from "node:net";
import {once} from "node:events";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

export async function isolated(t,count=3){
  const host="127.0.0.1";
  const probe=createServer().listen(0,host);
  await once(probe,"listening");
  const {port}=probe.address();
  probe.close();
  await once(probe,"close");
  const config={host,port,user:"postgres",database:"postgres",password:randomUUID()};
  const databaseDir=mkdtempSync(join(tmpdir(),"cp-race-"));
  const server=new EmbeddedPostgres({...config,persistent:false,
    databaseDir,
    initdbFlags:["--encoding=UTF8","--locale=C"],postgresFlags:["-h",host,"-c","fsync=off"],
    onLog:msg=>{if(/ERROR|FATAL/.test(msg)) console.error(msg.slice(0,170));}});
  await server.initialise();
  const windows=process.platform==="win32";
  const control=(...args)=>execFileSync(join(process.cwd(),"node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe"),
    ["-D",databaseDir,"-w",...args],{windowsHide:true,stdio:"ignore",timeout:30000});
  if(windows) control("-o","-p "+port+" -h "+host+" -c fsync=off","-l",join(databaseDir,"pg.log"),"start");
  else await server.start();
  const clients=[];
  t.after(async ()=>{
    await Promise.all(clients.map(c=>c.end()));
    if(windows){
      control("-m","fast","stop");
      rmSync(databaseDir,{recursive:true,maxRetries:4});
    } else await server.stop();
  });
  for(let i=0;i<count;i++){
    const client=new pg.Client({...config,statement_timeout:10000});
    await client.connect();
    clients.push(client);
  }
  const [admin]=clients;
  await admin.query(readFileSync("tests/db/bootstrap.sql","utf8"));
  await admin.query(readFileSync("supabase/setup_all.sql","utf8"));
  return clients;
}
