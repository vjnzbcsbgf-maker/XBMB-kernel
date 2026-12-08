import http from "node:http";
import os from "node:os";
import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(ROOT, "web");
const WORKSPACE = process.env.WORKSPACE || "/workspace";
const PASSWORD = process.env.XBMB_PASSWORD || "";
const PORT = Number(process.env.PORT || 8080);
const VERSION = "1.0.0";
const sessions = new Map();
const loginAttempts = new Map();
let qemuProcess = null;
let buildRunning = false;
let labLog = "";
const MIME = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml" };
const packages = [
  { name:"xbmb-base", version:"1.0.0", description:"Metadatos y estructura base del entorno XBMB.", status:"catalog" },
  { name:"xbmb-shell", version:"0.1.0", description:"Contrato de comandos y diseño de la shell XBMB.", status:"catalog" },
  { name:"xbmb-coreutils", version:"0.1.0", description:"Manifiesto de utilidades previstas para el userland.", status:"catalog" },
  { name:"pkx", version:"1.0.0", description:"Registro local de manifiestos PKX.", status:"catalog" }
];

function send(res, code, data, headers={}) {
  res.writeHead(code, { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", "x-content-type-options":"nosniff", "x-frame-options":"DENY", "referrer-policy":"no-referrer", ...headers });
  res.end(JSON.stringify(data));
}
function cookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) { const [k,...v] = part.trim().split("="); if (k === name) return decodeURIComponent(v.join("=")); }
  return "";
}
function token(req) { const t = cookie(req, "xbmb_session"), session=sessions.get(t); if (!session) return null; if (Date.now()-session.created > 43200000) { sessions.delete(t); return null; } return session; }
function equalSecret(a,b) {
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && crypto.timingSafeEqual(x,y);
}
async function body(req, limit=16384) {
  let data=""; for await (const chunk of req) { data += chunk; if (Buffer.byteLength(data)>limit) throw new Error("Request too large"); }
  return data ? JSON.parse(data) : {};
}
function safePath(input="") {
  if (typeof input !== "string" || input.includes("\\0") || input.length > 240) throw new Error("Ruta no válida");
  const clean = path.posix.normalize("/" + input.replaceAll("\\","/")).replace(/^\/+/, "");
  if (!clean || clean === "." || clean.split("/").some(p => p.startsWith("."))) throw new Error("Ruta reservada o vacía");
  const full = path.resolve(WORKSPACE, clean);
  if (full !== WORKSPACE && !full.startsWith(WORKSPACE + path.sep)) throw new Error("Ruta fuera del workspace");
  return { clean, full };
}
async function assertNoSymlinks(full) {
  const rel=path.relative(WORKSPACE,full).split(path.sep).filter(Boolean);
  let cursor=WORKSPACE;
  for (const part of rel) { cursor=path.join(cursor,part); try { const st=await fs.lstat(cursor); if(st.isSymbolicLink()) throw new Error("No se permiten enlaces simbólicos en el workspace"); } catch(e) { if(e.code==="ENOENT") break; throw e; } }
}
async function audit(action, detail={}) { const entry={time:new Date().toISOString(),action,...detail}; await fs.appendFile(path.join(WORKSPACE,".xbmb-audit.jsonl"),JSON.stringify(entry)+"\n",{mode:0o600}); }
async function ensureWorkspace() {
  await fs.mkdir(WORKSPACE, { recursive:true });
  await fs.mkdir(path.join(WORKSPACE, "packages"), { recursive:true });
  await fs.mkdir(path.join(WORKSPACE, "guest"), { recursive:true });
  const guestKernel = path.join(WORKSPACE, "guest", "xbmb.elf");
  try { await fs.access(guestKernel); }
  catch {
    try { await fs.copyFile(path.join(ROOT, "artifacts", "xbmb.elf"), guestKernel); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const state = path.join(WORKSPACE, ".xbmb-packages.json");
  try { await fs.access(state); } catch { await fs.writeFile(state, "[]\n", { mode:0o600 }); }
}
async function packageState() {
  try { return JSON.parse(await fs.readFile(path.join(WORKSPACE, ".xbmb-packages.json"), "utf8")); } catch { return []; }
}
async function savePackageState(state) {
  await fs.writeFile(path.join(WORKSPACE, ".xbmb-packages.json"), JSON.stringify(state,null,2)+"\n", { mode:0o600 });
}
async function api(req,res,url) {
  if (url.pathname === "/api/login" && req.method === "POST") {
    const ip = req.socket.remoteAddress || "unknown", now = Date.now();
    const attempt = loginAttempts.get(ip) || { count:0, until:0 };
    if (attempt.until > now) return send(res,429,{error:"Demasiados intentos. Espera unos minutos."});
    let data; try { data=await body(req); } catch { return send(res,400,{error:"JSON inválido"}); }
    if (!PASSWORD) return send(res,503,{error:"XBMB_PASSWORD no está configurada en el servidor."});
    if (!equalSecret(data.password || "", PASSWORD)) {
      attempt.count++; await audit("login.failure"); if (attempt.count >= 5) { attempt.count=0; attempt.until=now+300000; }
      loginAttempts.set(ip,attempt); return send(res,401,{error:"Contraseña incorrecta"});
    }
    loginAttempts.delete(ip);
    await audit("login.success");
    const id=crypto.randomBytes(32).toString("hex");
    sessions.set(id,{created:now});
    const secure=req.headers["x-forwarded-proto"]==="https" ? "; Secure" : "";
    return send(res,200,{ok:true},{ "set-cookie":`xbmb_session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure}` });
  }
  if (url.pathname === "/api/session" && req.method === "GET") return send(res,200,{authenticated:!!token(req),configured:!!PASSWORD});
  if (url.pathname === "/api/logout" && req.method === "POST") {
    if (!token(req)) return send(res,401,{error:"Autenticación requerida"});
    const id=cookie(req,"xbmb_session"); sessions.delete(id); await audit("logout");
    return send(res,200,{ok:true},{ "set-cookie":"xbmb_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
  }
  if (!token(req)) return send(res,401,{error:"Autenticación requerida"});
  if (url.pathname === "/api/audit" && req.method === "GET") { try { const raw=await fs.readFile(path.join(WORKSPACE,".xbmb-audit.jsonl"),"utf8"); return send(res,200,{events:raw.trim().split("\n").filter(Boolean).slice(-100).reverse().map(line=>JSON.parse(line))}); } catch { return send(res,200,{events:[]}); } }

  if (url.pathname === "/api/lab/status" && req.method === "GET") {
    let built=false; try { await fs.access(path.join(WORKSPACE,"guest","xbmb.elf")); built=true; } catch {}
    return send(res,200,{buildRunning,qemuRunning:!!qemuProcess,built,architecture:"aarch64",accelerator:"TCG",guestMemory:"256 MiB"});
  }
  if (url.pathname === "/api/lab/build" && req.method === "POST") {
    if (buildRunning) return send(res,409,{error:"Ya hay una compilación en curso"});
    if (qemuProcess) return send(res,409,{error:"Detén el guest antes de recompilar"});
    buildRunning=true;
    const out=path.join(WORKSPACE,"guest");
    await fs.mkdir(out,{recursive:true});
    try { await fs.unlink(path.join(out,"xbmb.elf")); } catch {}
    const child=spawn("make",["-B","-C",path.join(ROOT,"kernel"),"OUT="+out],{cwd:ROOT,env:{...process.env,CROSS_COMPILE:(os.arch()==="arm64" ? "" : "aarch64-linux-gnu-")},stdio:["ignore","pipe","pipe"]});
    let output="";
    const collect=chunk=>{ output=(output+chunk.toString()).slice(-12000); };
    child.stdout.on("data",collect); child.stderr.on("data",collect);
    const result=await new Promise(resolve=>{
      const timer=setTimeout(()=>{child.kill("SIGTERM");resolve({ok:false,output:output+"\nBuild timeout"});},120000);
      child.on("error",err=>{clearTimeout(timer);resolve({ok:false,output:output+"\n"+err.message});});
      child.on("close",code=>{clearTimeout(timer);resolve({ok:code===0,output,code});});
    });
    buildRunning=false; labLog=result.output;
    if (!result.ok) return send(res,500,{error:"Falló la compilación del kernel",output:result.output});
    await audit("lab.kernel.build",{result:"success"});
    return send(res,200,{ok:true,output:result.output});
  }
  if (url.pathname === "/api/lab/start" && req.method === "POST") {
    if (qemuProcess) return send(res,409,{error:"El guest ya está ejecutándose"});
    const kernel=path.join(WORKSPACE,"guest","xbmb.elf");
    try { await fs.access(kernel); } catch { return send(res,400,{error:"Primero compila el kernel ARM64"}); }
    try { await fs.unlink(path.join(WORKSPACE,"guest","serial.log")); } catch {}
    const args=["-machine","virt,accel=tcg","-nodefaults","-cpu","cortex-a57","-m","256M","-display","none","-monitor","none","-serial","file:"+path.join(WORKSPACE,"guest","serial.log"),"-no-reboot","-device","loader,file="+kernel+",cpu-num=0"];
    const child=spawn("qemu-system-aarch64",args,{cwd:WORKSPACE,stdio:["ignore","pipe","pipe"]});
    qemuProcess=child; labLog="QEMU TCG starting\n";
    child.stdout.on("data",chunk=>{labLog=(labLog+chunk.toString()).slice(-12000);});
    child.stderr.on("data",chunk=>{labLog=(labLog+chunk.toString()).slice(-12000);});
    child.on("error",err=>{labLog+="\nQEMU error: "+err.message;qemuProcess=null;});
    child.on("close",code=>{labLog+="\nQEMU exited: "+code;qemuProcess=null;});
    await audit("lab.guest.start",{machine:"virt",accelerator:"tcg"});
    return send(res,200,{ok:true,message:"QEMU TCG iniciado"});
  }
  if (url.pathname === "/api/lab/stop" && req.method === "POST") {
    if (qemuProcess) { qemuProcess.kill("SIGTERM"); await audit("lab.guest.stop"); }
    return send(res,200,{ok:true,message:"Señal de parada enviada"});
  }
  if (url.pathname === "/api/lab/console" && req.method === "GET") {
    let serial=""; try { serial=await fs.readFile(path.join(WORKSPACE,"guest","serial.log"),"utf8"); } catch {}
    return send(res,200,{output:(serial+"\n"+labLog).slice(-16000),running:!!qemuProcess});
  }
  if (url.pathname === "/api/health" && req.method === "GET") {
    const total=os.totalmem(), free=os.freemem();
    return send(res,200,{name:"XBMB WebOS",version:VERSION,status:"online",platform:process.platform,arch:process.arch,hostname:os.hostname(),uptime:Math.floor(os.uptime()),load:os.loadavg(),memory:{total,free,used:total-free},cpu:os.cpus()[0]?.model || "unknown",kernel:qemuProcess ? "XBMB ARM64 early-boot guest (QEMU TCG)" : "Linux host kernel (XBMB guest stopped)",workspace:WORKSPACE});
  }
  if (url.pathname === "/api/terminal" && req.method === "POST") {
    let data; try { data=await body(req,4096); } catch { return send(res,400,{error:"Entrada inválida"}); }
    const cmd=String(data.command || "").trim();
    if (!cmd || cmd.length>300) return send(res,400,{error:"Comando vacío o demasiado largo"});
    let output="";
    if (cmd==="help") output="Comandos disponibles: help, version, uname, pwd, ls, cat <archivo>, status, pkx list";
    else if (cmd==="version") output="XBMB WebOS 1.0.0";
    else if (cmd==="uname") output=`${os.type()} ${os.release()} ${os.arch()}`;
    else if (cmd==="whoami") output="xbmb";
    else if (cmd==="date") output=new Date().toISOString();
    else if (cmd==="pwd") output="/workspace";
    else if (cmd==="ls") { const names=(await fs.readdir(WORKSPACE)).filter(n=>!n.startsWith(".")); output=names.sort().join("  ") || "(workspace vacío)"; }
    else if (cmd==="status") output=`Host: ${os.hostname()}\nPlatform: ${process.platform}/${process.arch}\nRAM libre: ${Math.round(os.freemem()/1024/1024)} MiB\nXBMB guest: ${qemuProcess ? "QEMU TCG activo" : "detenido"}`;
    else if (cmd==="pkx list") { const installed=await packageState(); output=installed.length ? installed.map(p=>p.name+" "+p.version+" ["+p.type+"]").join("\n") : "No hay paquetes registrados."; }
    else if (cmd.startsWith("pkx search ")) { const q=cmd.slice(11).toLowerCase(); output=packages.filter(p=>(p.name+" "+p.description).toLowerCase().includes(q)).map(p=>p.name+" "+p.version+" — "+p.description).join("\n") || "Sin resultados."; }
    else if (cmd.startsWith("cat ")) {
      try { const {full}=safePath(cmd.slice(4).trim()); await assertNoSymlinks(full); const stat=await fs.stat(full); if (!stat.isFile() || stat.size>32768) throw new Error("Sólo archivos de hasta 32 KiB"); output=await fs.readFile(full,"utf8"); }
      catch(e) { output="cat: "+e.message; }
    } else output="Comando no permitido. Escribe help. No se ejecutan comandos arbitrarios ni shell del host.";
    await audit("terminal.command",{command:cmd.split(/\s+/)[0]});
    return send(res,200,{ok:true,output});
  }
  if (url.pathname === "/api/files" && req.method === "GET") {
    const dir=url.searchParams.get("path") || "";
    try {
      if (!dir) {
        const items=await fs.readdir(WORKSPACE,{withFileTypes:true});
        return send(res,200,{path:"",items:items.filter(x=>!x.name.startsWith(".")).map(x=>({name:x.name,type:x.isDirectory()?"directory":"file"}))});
      }
      const {full,clean}=safePath(dir); await assertNoSymlinks(full); const items=await fs.readdir(full,{withFileTypes:true});
      return send(res,200,{path:clean,items:items.map(x=>({name:x.name,type:x.isDirectory()?"directory":"file"}))});
    } catch(e) { return send(res,400,{error:e.message}); }
  }
  if (url.pathname === "/api/files/read" && req.method === "GET") {
    try { const {full,clean}=safePath(url.searchParams.get("path") || ""); await assertNoSymlinks(full); const st=await fs.stat(full); if(!st.isFile()||st.size>65536) throw new Error("Archivo no válido o supera 64 KiB"); return send(res,200,{path:clean,content:await fs.readFile(full,"utf8")}); }
    catch(e) { return send(res,400,{error:e.message}); }
  }
  if (url.pathname === "/api/files/mkdir" && req.method === "POST") {
    let data; try { data=await body(req); } catch { return send(res,400,{error:"Entrada inválida"}); }
    try { const {full,clean}=safePath(data.path); await assertNoSymlinks(full); await fs.mkdir(full,{recursive:false}); await audit("file.mkdir",{path:clean}); return send(res,200,{ok:true,path:clean}); } catch(e) { return send(res,400,{error:e.message}); }
  }
  if (url.pathname === "/api/files/delete" && req.method === "POST") {
    let data; try { data=await body(req); } catch { return send(res,400,{error:"Entrada inválida"}); }
    try { const {full,clean}=safePath(data.path); await assertNoSymlinks(full); await fs.rm(full,{recursive:false,force:false}); await audit("file.delete",{path:clean}); return send(res,200,{ok:true,path:clean}); }
    catch(e) { return send(res,400,{error:e.message}); }
  }
  if (url.pathname === "/api/files/write" && req.method === "POST") {
    let data; try { data=await body(req,70000); } catch { return send(res,400,{error:"Entrada inválida"}); }
    try { const {full,clean}=safePath(data.path); if(typeof data.content!=="string"||Buffer.byteLength(data.content)>65536) throw new Error("Contenido inválido (máximo 64 KiB)"); await fs.mkdir(path.dirname(full),{recursive:true}); await assertNoSymlinks(full); await fs.writeFile(full,data.content,{mode:0o600,flag:"w"}); await audit("file.write",{path:clean}); return send(res,200,{ok:true,path:clean}); }
    catch(e) { return send(res,400,{error:e.message}); }
  }
  if (url.pathname === "/api/pkx" && req.method === "GET") {
    const installed=await packageState();
    return send(res,200,{packages:packages.map(p=>({...p,installed:installed.some(x=>x.name===p.name)}))});
  }
  if (url.pathname === "/api/pkx/install" && req.method === "POST") {
    let data; try { data=await body(req); } catch { return send(res,400,{error:"Entrada inválida"}); }
    const pkg=packages.find(p=>p.name===data.name); if(!pkg) return send(res,404,{error:"Paquete no encontrado"});
    const state=await packageState(); if(!state.some(p=>p.name===pkg.name)) state.push({name:pkg.name,version:pkg.version,installedAt:new Date().toISOString(),type:"manifest-only"});
    await savePackageState(state); await audit("pkx.register",{name:pkg.name});
    return send(res,200,{ok:true,message:"Manifiesto registrado. Este prototipo no instala binarios ejecutables.",installed:state});
  }
  if (url.pathname === "/api/pkx/remove" && req.method === "POST") {
    let data; try { data=await body(req); } catch { return send(res,400,{error:"Entrada inválida"}); }
    const state=(await packageState()).filter(p=>p.name!==data.name); await savePackageState(state); await audit("pkx.remove",{name:String(data.name||"")}); return send(res,200,{ok:true,installed:state});
  }
  return send(res,404,{error:"Endpoint no encontrado"});
}
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost");
    if(url.pathname.startsWith("/api/")) return await api(req,res,url);
    const rel=url.pathname==="/"?"index.html":decodeURIComponent(url.pathname.slice(1));
    const target=path.resolve(WEB,rel);
    if(target!==WEB && !target.startsWith(WEB+path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
    try { const data=await fs.readFile(target); res.writeHead(200,{"content-type":MIME[path.extname(target)]||"application/octet-stream","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"no-referrer","content-security-policy":"default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'","cache-control":"no-cache"}); res.end(data); }
    catch { res.writeHead(404); res.end("Not found"); }
  } catch(e) { send(res,500,{error:"Error interno"}); console.error(e); }
});
await ensureWorkspace();
server.listen(PORT,"0.0.0.0",()=>console.log(`XBMB WebOS 1.0.0 listening on :${PORT}`));
