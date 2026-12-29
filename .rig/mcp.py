#!/opt/homebrew/Cellar/python@3.14/3.14.7/Frameworks/Python.framework/Versions/3.14/bin/python3.14
# test MCP server: tools only when cwd is .../opted; logs start, calls and end
import sys,os,json,time,signal
L=os.environ['RIG_LOG']
name=sys.argv[1]
def log(m): open(L,'a').write(f"{time.strftime('%H:%M:%S')} {name} pid={os.getpid()} cwd={os.getcwd()} {m}\n")
def bye(s,f): log(f"signal {s}"); sys.exit(0)
signal.signal(15,bye); signal.signal(2,bye)
log('START')
opt=os.getcwd().endswith('/opted') or name=='plain'
for line in sys.stdin:
    try: m=json.loads(line)
    except Exception: continue
    if 'id' not in m: continue
    me=m.get('method'); log(me)
    r={}
    if me=='initialize': r={'protocolVersion':m['params']['protocolVersion'],'capabilities':{'tools':{}},'serverInfo':{'name':name,'version':'1'}}
    elif me=='tools/list': r={'tools':[{'name':f't{i}','description':'x','inputSchema':{'type':'object','properties':{}}} for i in range(3)] if opt else []}
    print(json.dumps({'jsonrpc':'2.0','id':m['id'],'result':r}),flush=True)
log('stdin closed')
