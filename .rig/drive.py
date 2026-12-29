import ctypes,ctypes.wintypes as w,os,sys,json,subprocess,time,threading,shutil,hashlib,re
R=os.environ['RIG_R']; AGY=os.environ['RIG_AGY']; BUN=os.environ['RIG_BUN']; O=R+'/out'; H=R+'/person'; UD=R+'/orca'; G=H+'/.gemini'; AD=G+'/antigravity-cli'
os.makedirs(O,exist_ok=True)
GOOD='2028-06-01T00:00:00Z'; OLD='2026-01-01T00:00:00Z'
class CRED(ctypes.Structure): _fields_=[('Flags',w.DWORD),('Type',w.DWORD),('TargetName',w.LPWSTR),('Comment',w.LPWSTR),('LastWritten',w.FILETIME),('Size',w.DWORD),('Blob',ctypes.POINTER(ctypes.c_ubyte)),('Persist',w.DWORD),('AttrCount',w.DWORD),('Attrs',ctypes.c_void_p),('TargetAlias',w.LPWSTR),('UserName',w.LPWSTR)]
A=ctypes.WinDLL('advapi32',use_last_error=True)
def put(user,at,exp,extra=''):
    b=body(at,exp,extra).encode(); buf=(ctypes.c_ubyte*len(b))(*b)
    c=CRED(Type=1,TargetName='gemini:'+user,Size=len(b),Blob=buf,Persist=2,UserName=user)
    if not A.CredWriteW(ctypes.byref(c),0): print('  CredWrite failed',ctypes.get_last_error())
def get(user):
    p=ctypes.POINTER(CRED)()
    if not A.CredReadW('gemini:'+user,1,0,ctypes.byref(p)): return None
    s=ctypes.string_at(p.contents.Blob,p.contents.Size).decode('utf8','replace'); A.CredFree(p); return s
def body(at,exp,extra=''): return '{"token":{"access_token":"%s","token_type":"Bearer","refresh_token":"RT1","expiry":"%s"},"auth_method":"consumer"%s}'%(at,exp,extra)
def tag(s): return None if s is None else ' '.join(m[:14] for m in re.findall(r'"(?:access|refresh)_token":"([^"]*)"',s)) or 'undecoded %d bytes'%len(s)
def flag(n,on):
    p=O+'/'+n
    if on: open(p,'w').write('RT1' if n=='rot' else '')
    elif os.path.exists(p): os.remove(p)
def logs():
    for n in ('api.log','mcp.log'): open(O+'/'+n,'w').close()
def rmtree(p):
    for i in range(20):
        shutil.rmtree(p,ignore_errors=True)
        if not os.path.exists(p): return
        time.sleep(.3)
    print('  could not clear',p)
def fresh():
    for u in ('antigravity','antigravity-unified'): A.CredDeleteW('gemini:'+u,1,0)
    for n in ('rot','big'): flag(n,False)
    rmtree(H); rmtree(UD); os.makedirs(AD+'/mcp/scoped'); os.makedirs(G+'/config'); os.makedirs(UD)
    json.dump({'mcpServers':{n:{'command':sys.executable,'args':[R+'/mcp.py',n]} for n in ('scoped','plain')}},open(G+'/config/mcp_config.json','w'))
    open(G+'/config/config.json','w').write('{"gw":1}'); open(AD+'/installation_id','w').write('rig-id')
    for i in range(3): open(f'{AD}/mcp/scoped/t{i}.json','w').write('{}')
    logs()
E={**os.environ,'USERPROFILE':H,'HOME':H,'PATH':os.path.dirname(AGY)+';'+os.environ['PATH'],'RIG_LOG':O+'/mcp.log','RIG_UD':UD,'AGY_CLI_DISABLE_AUTO_UPDATE':'true','CLOUD_CODE_URL':'http://127.0.0.1:38917','HTTPS_PROXY':'http://127.0.0.1:38918','NO_PROXY':'127.0.0.1,localhost','AGY_CA_CERT':R+'/tls/c.pem','SSL_CERT_FILE':R+'/tls/c.pem'}
for k in ('GH_TOKEN','GITHUB_TOKEN'): E.pop(k,None)
def own(show=True):
    try: r=subprocess.run([AGY,'usage','--output-format','json'],env=E,cwd=R,capture_output=True,text=True,timeout=40,stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired: print("  person's agy: TIMEOUT"); return
    ok='"SUCCESS"' in r.stdout and 'remaining_fraction' in r.stdout
    print("  person's agy:",'ok' if ok else f'exit {r.returncode} {r.stdout[-150:]!r} {r.stderr[-250:]!r}')
seen=set()
def scan():
    for d,ds,fs in os.walk(UD):
        for n in ds+fs:
            p=os.path.join(d,n)
            try: s=os.lstat(p)
            except OSError: continue
            if s.st_file_attributes&0x400: 
                try: t=os.readlink(p)
                except OSError: t='?'
                seen.add(('link',re.sub(r'run-[^\\/]*','run',p[len(UD):]),re.sub(r'run-[^\\/]*','run',t)))
            if 'oauth-token' in n: seen.add(('login file',n))
def start(mode=''): return subprocess.Popen([BUN,'.rig/read.ts'],env={**E,'RIG_MODE':mode},stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8')
def orca(mode=''):
    p=start(mode); out=[]; th=threading.Thread(target=lambda:out.append(p.stdout.read())); th.start(); t=time.time()
    while p.poll() is None and time.time()-t<60: scan(); time.sleep(.05)
    if p.poll() is None: p.kill(); print('  orca TIMEOUT')
    th.join(5); print('  orca '+' | '.join(l for l in ''.join(out).splitlines() if l.strip())[:700])
def rd(n): return open(O+'/'+n,errors='replace').read()
def agys(): return subprocess.run(['tasklist','/FI','IMAGENAME eq agy.exe','/NH'],capture_output=True,text=True).stdout.count('agy.exe')
def total():
    a=rd('api.log'); left=[os.path.join(d,n)[len(UD):] for d,ds,fs in os.walk(UD) for n in ds+fs]
    print(f"  servers={rd('mcp.log').count('START')} lists={len(os.listdir(AD+'/mcp/scoped')) if os.path.isdir(AD+'/mcp/scoped') else 0} account={sorted(set(re.findall(r'Quota.*auth=(.*)',a)))} renew={re.findall(r'(?:ROTATED|REFUSED).*',a)} token calls={len(re.findall(r' /token',a))}")
    print(f"  store: legacy={tag(get('antigravity'))} unified={tag(get('antigravity-unified'))} files={ {n:tag(open(AD+'/'+n).read()) for n in os.listdir(AD) if 'oauth' in n} } left={left} agy running={agys()}")
def snap(): return {os.path.join(d,n)[len(G):]:hashlib.sha1(open(os.path.join(d,n),'rb').read()).hexdigest() for d,_,fs in os.walk(G) for n in fs}
def case(t): print('== '+t,flush=True)
api=subprocess.Popen([sys.executable,R+'/api.py'],stderr=subprocess.DEVNULL); time.sleep(1.5)
UNI=',"unified":true'
def st():
    left=[1 for d,ds,_ in os.walk(UD) for n in ds if n.startswith('run-') or n=='naming']
    print('  store:',tag(get('antigravity')),'/',tag(get('antigravity-unified')),'| real files:',[n for n in os.listdir(AD) if 'oauth' in n],'| folders left:',len(left),'| agy running:',agys(),flush=True)
def go(mode,off): E['RIG_OFF']='1' if off else ''; E['RIG_AGY']=AGY; orca(mode)
def setup(kind,exp=OLD):
    fresh(); u='antigravity-unified' if kind=='unified' else 'antigravity'; put(u,'OLD',exp,UNI if kind=='unified' else '')
    if kind=='unified': open(G+'/antigravity-unified-session','w').close()
UNI=',"unified":true'
try:
    for mode in ('signin','listing','naming'):
        for kind in ('legacy','unified'):
            for off in (True,False):
                case(f"{mode}, {kind}, renewed login too big for the store, {'BEFORE' if off else 'AFTER'}"); setup(kind); flag('big',True); go(mode,off); st(); flag('big',False); own()
    for off in (True,False):
        w='BEFORE' if off else 'AFTER'
        case('listing, nobody signed in, '+w); fresh(); go('listing',off)
        case('listing, store accepts the renewed login, '+w); setup('legacy'); flag('rot',True); go('listing',off); st(); own()
        case('listing, login in a file, '+w); fresh(); open(AD+'/antigravity-oauth-token','w').write(body('FILE0001',GOOD)); go('listing',off); st()
        case('three listings at once, too big, '+w); setup('legacy'); flag('big',True); go('three',off); st(); flag('big',False); own()
    case('logout during a listing, too big, AFTER'); setup('legacy'); flag('big',True); E['RIG_OFF']=''; p=start('listing'); time.sleep(2.5); print('  ',subprocess.run([AGY,'logout'],env=E,capture_output=True,text=True,timeout=30).stdout.strip()); p.wait(); print('  ',p.stdout.read()[-160:].strip()); st()
    case("control: person's agy alone, too big, twice"); setup('legacy'); flag('big',True); own(); st(); own(); st()
finally: api.kill()
