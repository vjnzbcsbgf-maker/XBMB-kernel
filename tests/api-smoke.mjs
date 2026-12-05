import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const root=process.cwd();
const workspace=await mkdtemp(path.join(os.tmpdir(),"xbmb-test-"));
const password="test-password-for-ci-only";
const probe=net.createServer();
await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(0,"127.0.0.1",resolve);});
const port=probe.address().port;
await new Promise(resolve=>probe.close(resolve));
const child=spawn(process.execPath,["server.mjs"],{cwd:root,env:{...process.env,WORKSPACE:workspace,XBMB_PASSWORD:password,PORT:String(port)},stdio:["ignore","pipe","pipe"]});
let logs="";
child.stdout.on("data",x=>logs+=x.toString());
child.stderr.on("data",x=>logs+=x.toString());
const base="http://127.0.0.1:"+port;
async function request(route,options={}){return fetch(base+route,options);}
try {
  let ready=false;
  for(let i=0;i<60;i++){
    if(child.exitCode!==null) throw new Error("Server exited: "+logs);
    try { const r=await request("/api/session"); if(r.ok){ready=true;break;} } catch {}
    await delay(100);
  }
  assert.equal(ready,true,"server did not become ready");
  const unauth=await request("/api/health");
  assert.equal(unauth.status,401,"health API must require login");
  const login=await request("/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password})});
  assert.equal(login.status,200,"login should succeed");
  const cookie=(login.headers.get("set-cookie")||"").split(";")[0];
  assert.match(cookie,/^xbmb_session=/);
  const authHeaders={"content-type":"application/json","cookie":cookie};
  const health=await request("/api/health",{headers:authHeaders});
  assert.equal(health.status,200);
  assert.equal((await health.json()).version,"1.0.0");
  const write=await request("/api/files/write",{method:"POST",headers:authHeaders,body:JSON.stringify({path:"smoke.txt",content:"XBMB API OK"})});
  assert.equal(write.status,200);
  const read=await request("/api/files/read?path=smoke.txt",{headers:authHeaders});
  assert.equal((await read.json()).content,"XBMB API OK");
  const traversal=await request("/api/files/read?path=..%2Fetc%2Fpasswd",{headers:authHeaders});
  assert.equal(traversal.status,400,"workspace traversal must be rejected");
  await symlink("/etc/passwd",path.join(workspace,"escape-link"));
  const linkRead=await request("/api/files/read?path=escape-link",{headers:authHeaders});
  assert.equal(linkRead.status,400,"workspace symlinks must be rejected");
  const terminal=await request("/api/terminal",{method:"POST",headers:authHeaders,body:JSON.stringify({command:"version"})});
  assert.match((await terminal.json()).output,/1.0.0/);
  const denied=await request("/api/terminal",{method:"POST",headers:authHeaders,body:JSON.stringify({command:"id"})});
  assert.match((await denied.json()).output,/Comando no permitido/);
  const pkx=await request("/api/pkx",{headers:authHeaders});
  assert.equal(pkx.status,200);
  const register=await request("/api/pkx/install",{method:"POST",headers:authHeaders,body:JSON.stringify({name:"xbmb-base"})});
  assert.equal(register.status,200);
  const audit=await request("/api/audit",{headers:authHeaders});
  assert.equal(audit.status,200);
  const remove=await request("/api/files/delete",{method:"POST",headers:authHeaders,body:JSON.stringify({path:"smoke.txt"})});
  assert.equal(remove.status,200);
  const logout=await request("/api/logout",{method:"POST",headers:authHeaders,body:"{}"});
  assert.equal(logout.status,200);
  const after=await request("/api/health",{headers:authHeaders});
  assert.equal(after.status,401,"logout must invalidate session");
  process.stdout.write("XBMB API smoke test passed: auth, health, workspace, shell, PKX, audit and logout.\n");
} catch(error) {
  process.stderr.write(logs+"\n");
  throw error;
} finally {
  child.kill("SIGTERM");
  await delay(100);
  await rm(workspace,{recursive:true,force:true});
}
