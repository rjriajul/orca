# fake Google on localhost: plain API on 38917, CONNECT proxy that ends TLS itself on 38918. Never dials out.
import http.server,json,time,ssl,threading,os
import os
R=os.environ['RIG_R']
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(R+'/tls/c.pem',R+'/tls/k.pem')
class H(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def do_CONNECT(self):
        self.send_response(200); self.end_headers(); self.wfile.flush()
        host=self.path
        try: s=ctx.wrap_socket(self.connection,server_side=True)
        except Exception as e: open(R+'/out/api.log','a').write(f"{time.strftime('%H:%M:%S')} TLSFAIL {host} {e}\n"); self.close_connection=True; return
        self.connection=s; self.rfile=s.makefile('rb'); self.wfile=s.makefile('wb'); self.close_connection=False
    def do(self):
        n=int(self.headers.get('content-length') or 0); body=self.rfile.read(n).decode('latin1'); p=self.path
        open(R+'/out/api.log','a').write(f"{time.strftime('%H:%M:%S')} {self.command} {self.headers.get('host')} {p[:70]} auth={(self.headers.get('authorization') or '-')[-12:]}\n")
        if p=='/token' and os.path.exists(R+'/out/failtoken'): self.close_connection=True; self.connection.close(); return
        time.sleep(1.5 if 'Quota' in p else 0.35)
        if 'loadCodeAssist' in p: b={'currentTier':{'id':'standard-tier','name':'t'},'paidTier':{'id':'g1-pro-tier','name':'p'},'cloudaicompanionProject':'fake','allowedTiers':[{'id':'standard-tier','isDefault':True}]}
        elif 'retrieveUserQuotaSummary' in p: b={'groups':[{'displayName':'Gemini','buckets':[{'bucketId':'weekly','displayName':'Weekly','window':'weekly','remainingFraction':0.5,'resetTime':'2027-01-02T00:00:00Z'}]}]}
        elif 'fetchAvailableModels' in p: b={'models':{'rig-model':{'displayName':'Rig','maxTokens':1000,'apiProvider':'API_PROVIDER_GOOGLE_GEMINI','modelProvider':'MODEL_PROVIDER_GOOGLE','model':'MODEL_PLACEHOLDER_M1','quotaInfo':{'remainingFraction':1}}},'defaultAgentModelId':'rig-model','agentModelSorts':[{'displayName':'R','groups':[{'modelIds':['rig-model']}]}]}
        elif 'fetchAdminControls' in p: b={'adminControlsApplicable':False,'mcpSetting':{'mcpEnabled':True}}
        elif 'fetchUserInfo' in p: b={'userSettings':{'telemetryEnabled':False}}
        elif 'userinfo' in p: b={'id':'1','email':'rig@example.invalid','verified_email':True,'name':'Rig'}
        elif 'token' in p and os.path.exists(R+'/out/rot'):
            import urllib.parse as u
            rt=u.parse_qs(body).get('refresh_token',['?'])[0]; live=open(R+'/out/rot').read().strip()
            if rt!=live:
                open(R+'/out/api.log','a').write(f"REFUSED {rt} (live {live})\n")
                d=b'{"error":"invalid_grant"}'; self.send_response(400); self.send_header('content-type','application/json'); self.send_header('content-length',str(len(d))); self.end_headers(); self.wfile.write(d); self.wfile.flush(); return
            new='RT'+str(int(live[2:])+1); open(R+'/out/rot','w').write(new); open(R+'/out/api.log','a').write(f"ROTATED {rt} -> {new}\n")
            b={'access_token':'AT-'+new,'refresh_token':new,'expires_in':3600,'token_type':'Bearer'}
        elif 'token' in p and os.path.exists(R+'/out/big'): b={'access_token':'B'*3000,'expires_in':3600,'token_type':'Bearer'}
        elif 'token' in p: b={'access_token':'rig-fake','expires_in':3600,'token_type':'Bearer'}
        else: b={}
        d=json.dumps(b).encode(); self.send_response(200); self.send_header('content-type','application/json'); self.send_header('content-length',str(len(d))); self.end_headers(); self.wfile.write(d); self.wfile.flush()
    do_GET=do_POST=do
    def log_message(self,*a): pass
class S(http.server.ThreadingHTTPServer):
    daemon_threads=True
    def handle_error(self,*a): pass
threading.Thread(target=S(('127.0.0.1',38918),H).serve_forever,daemon=True).start()
S(('127.0.0.1',38917),H).serve_forever()

