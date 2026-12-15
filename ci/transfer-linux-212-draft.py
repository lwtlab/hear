"""Transfer only exact planned files into one existing draft. Never publishes or tags."""
import pathlib,json,subprocess,hashlib,sys,re,time
ROOT=pathlib.Path(__file__).resolve().parent.parent;PLAN=json.loads((ROOT/'ci/linux-212-transfer-plan.json').read_text());OUT=ROOT/'transfer-receipt.json';HISTORY=[]
assert PLAN['releaseId']==482555351 and PLAN['tag']=='v2.1.2' and PLAN['target']=='601c0b63a0959667094deb51656cd71b61844580'
assert PLAN['source']=='2d1ec19b325ace30ac443edbe764e5f49ca8eef3' and PLAN['candidateRun']=='49314986484'
ITEMS={a['name']:a for a in PLAN['assets']};assert len(ITEMS)==16 and all(re.fullmatch(r'[A-Za-z0-9._-]+',n) for n in ITEMS)
def cli(args):
 z=subprocess.run(['gh',*args],capture_output=True,text=True,timeout=1200)
 if z.returncode:raise RuntimeError(re.sub(r'https?://\S+','<URL>',z.stderr)[-1000:])
 return z.stdout
def api(path,method='GET'):return json.loads(cli(['api','--method',method,'repos/lwtlab/hear/'+path]) or 'null')
def release():
 r=api('releases/'+str(PLAN['releaseId']));assert r['tag_name']==PLAN['tag'] and r['draft'] is True and r['target_commitish']==PLAN['target'];return {a['name']:a for a in r['assets']}
def exact(asset,item):return asset and asset['state']=='uploaded' and asset['size']==item['bytes'] and asset['digest']=='sha256:'+item['sha256']
def save(status):OUT.write_text(json.dumps({'status':status,'releaseId':PLAN['releaseId'],'source':PLAN['source'],'candidateRun':PLAN['candidateRun'],'history':HISTORY},indent=2)+'\n')
def preflight():
 run=api('actions/runs/'+PLAN['candidateRun']);assert run['status']=='completed' and run['conclusion']=='success' and run['head_sha']==PLAN['candidateWorkflow']
 artifact=api('actions/artifacts/'+str(PLAN['candidateArtifact']['id']));assert not artifact['expired'] and artifact['name']==PLAN['candidateArtifact']['name'] and artifact['digest']==PLAN['candidateArtifact']['digest']
 assets=release();assert set(assets).issubset(ITEMS)
 for name,a in assets.items():assert exact(a,ITEMS[name]) or (a['state']=='starter' and a['size']==0 and not a.get('digest'))
preflight()
if '--check' in sys.argv:print('PASS exact upstream, archive digest, draft identity and existing assets');sys.exit(0)
try:
 save('TRANSFERRING');candidate=ROOT/'candidate';c=json.loads((candidate/'candidate.json').read_text());assert c['source']==PLAN['source'] and c['workflow']==PLAN['candidateWorkflow'] and c['run']==PLAN['candidateRun'] and c['version']=='2.1.2'
 for a in c['assets']:assert a==ITEMS[a['name']]
 for name,item in ITEMS.items():
  a=release().get(name)
  if exact(a,item):HISTORY.append({'name':name,'status':'EXACT_EXISTING_PRESERVED'});save('TRANSFERRING');continue
  if a:assert a['state']=='starter' and a['size']==0 and not a.get('digest');api('releases/assets/'+str(a['id']),'DELETE')
  f=candidate/name
  if not f.is_file():
   assert name.startswith(('AIHear-2.1.0-arm64','AIHear-2.1.1-windows')) or name in ['latest.yml','latest-mac.yml']
   dest=ROOT/'mirrors';dest.mkdir(exist_ok=True);cli(['release','download','v2.1.1','-R','lwtlab/hear','--pattern',name,'--dir',str(dest)]);f=dest/name
  with f.open('rb') as stream:assert f.stat().st_size==item['bytes'] and hashlib.file_digest(stream,'sha256').hexdigest()==item['sha256']
  print('Uploading verified asset '+name,flush=True)
  cli(['release','upload',PLAN['tag'],'-R','lwtlab/hear',str(f)]);assert exact(release().get(name),item);HISTORY.append({'name':name,'status':'UPLOADED_SHA256_VERIFIED'});save('TRANSFERRING')
 final=release();assert len(final)==16 and all(exact(final.get(n),i) for n,i in ITEMS.items());save('PASS_ALL_16_EXACT_DRAFT_ASSETS');print('PASS all16 draft assets; no publish or tag mutation',flush=True)
except Exception:save('FAILED');raise
