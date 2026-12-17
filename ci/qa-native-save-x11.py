"""Operate a reviewed GTK Save File layout through XTest on owned private Xvfb."""
import os,sys,pathlib,subprocess,re,ctypes,time,json
pid=int(sys.argv[1]);target=pathlib.Path(sys.argv[2]).resolve()
assert '/xvfb-run.' in os.environ.get('XAUTHORITY','')
assert int(os.environ['DISPLAY'][1:].split('.')[0])>=90
assert pathlib.Path(os.environ['XAUTHORITY']).stat().st_uid==os.getuid()
assert pathlib.Path('/proc',str(pid)).stat().st_uid==os.getuid()
assert target.parent.is_dir() and not target.exists() and '/qa-upgrade-results/exports/' in str(target)
def run(*a):return subprocess.check_output(a,text=True,timeout=5)
ids=re.findall(r'(0x[0-9a-f]+) "Save File"',run('xwininfo','-root','-tree'));owned=[]
for wid in ids:
 props=run('xprop','-id',wid,'_NET_WM_PID','WM_NAME');info=run('xwininfo','-id',wid)
 if re.search(r'_NET_WM_PID\(CARDINAL\) = '+str(pid)+r'\b',props) and 'Map State: IsViewable' in info:owned.append((wid,info))
assert len(owned)==1,{'error':'Expected one visible Save File dialog for exact owned PID','ids':ids,'tree':run('xwininfo','-root','-tree'),'props':[run('xprop','-id',w,'_NET_WM_PID','WM_NAME') for w in ids]}
wid,info=owned[0]
field=lambda label:int(re.search(re.escape(label)+r':\s*(-?\d+)',info).group(1))
left,top,width,height=[field(k) for k in ['Absolute upper-left X','Absolute upper-left Y','Width','Height']]
assert 1000<=width<=1400 and 700<=height<=1000,'Dialog differs from reviewed GTK screenshot layout'
x=ctypes.CDLL('libX11.so.6');xt=ctypes.CDLL('libXtst.so.6')
x.XOpenDisplay.argtypes=[ctypes.c_char_p];x.XOpenDisplay.restype=ctypes.c_void_p
x.XKeysymToKeycode.argtypes=[ctypes.c_void_p,ctypes.c_ulong];x.XKeysymToKeycode.restype=ctypes.c_ubyte
x.XKeycodeToKeysym.argtypes=[ctypes.c_void_p,ctypes.c_ubyte,ctypes.c_int];x.XKeycodeToKeysym.restype=ctypes.c_ulong
x.XSetInputFocus.argtypes=[ctypes.c_void_p,ctypes.c_ulong,ctypes.c_int,ctypes.c_ulong]
x.XSync.argtypes=[ctypes.c_void_p,ctypes.c_int];x.XCloseDisplay.argtypes=[ctypes.c_void_p]
xt.XTestFakeKeyEvent.argtypes=[ctypes.c_void_p,ctypes.c_uint,ctypes.c_int,ctypes.c_ulong]
xt.XTestFakeButtonEvent.argtypes=[ctypes.c_void_p,ctypes.c_uint,ctypes.c_int,ctypes.c_ulong]
xt.XTestFakeMotionEvent.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_int,ctypes.c_int,ctypes.c_ulong]
d=x.XOpenDisplay(None);assert d
try:
 def key(code,down):assert xt.XTestFakeKeyEvent(d,code,int(down),0)
 def press(code):key(code,True);key(code,False)
 def click(a,b):
  assert xt.XTestFakeMotionEvent(d,-1,a,b,0)
  assert xt.XTestFakeButtonEvent(d,1,1,0) and xt.XTestFakeButtonEvent(d,1,0,0)
  x.XSync(d,False);time.sleep(.1)
 x.XSetInputFocus(d,int(wid,16),1,0);x.XSync(d,False)
 click(left+width//3,top+25)
 ctrl=x.XKeysymToKeycode(d,0xffe3);shift=x.XKeysymToKeycode(d,0xffe1);assert ctrl and shift
 key(ctrl,True);press(x.XKeysymToKeycode(d,ord('a')));key(ctrl,False)
 for c in str(target):
  assert c.isascii() and (c.isalnum() or c in '/-._')
  symbol=ord(c);code=x.XKeysymToKeycode(d,symbol);assert code
  shifted=x.XKeycodeToKeysym(d,code,0)!=symbol
  if shifted:assert x.XKeycodeToKeysym(d,code,1)==symbol;key(shift,True)
  press(code)
  if shifted:key(shift,False)
 x.XSync(d,False);time.sleep(.2)
 click(left+width-50,top+height-24)
 print(json.dumps({'pid':pid,'dialog':wid,'filename':target.name,'interaction':'XTest native Name Ctrl+A, type, Save click','reviewedLayout':{'width':width,'height':height}}))
finally:x.XCloseDisplay(d)
