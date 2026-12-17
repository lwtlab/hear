"""Inspect the installed theme/desktop entry and one owned Xvfb window's real icon."""
import hashlib,json,os,pathlib,re,subprocess,sys
import gi
gi.require_version('Gtk','3.0')
from gi.repository import Gtk,GdkPixbuf,GLib
pid=int(sys.argv[1]);window=sys.argv[2];out=pathlib.Path(sys.argv[3]).resolve()
assert os.environ.get('GITHUB_ACTIONS')=='true'
assert os.environ.get('XAUTHORITY','').find('/xvfb-run.')>=0
assert int(os.environ['DISPLAY'][1:].split('.')[0])>=90
assert pathlib.Path('/proc',str(pid)).stat().st_uid==os.getuid()
assert out.name=='icons' and out.parent.name=='qa-upgrade-results'
out.mkdir(exist_ok=False)
def run(args):return subprocess.check_output(args,text=True,timeout=15)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
owner=run(['xprop','-id',window,'_NET_WM_PID']);assert int(owner.split('=')[-1].strip())==pid
classes=re.findall(r'"([^"]+)"',run(['xprop','-id',window,'WM_CLASS']));assert 'aihear' in [s.lower() for s in classes]
desktop=pathlib.Path('/usr/share/applications/aihear.desktop');assert desktop.is_file()
entry={}
for line in desktop.read_text().splitlines():
    if '=' in line:
        key,value=line.split('=',1);entry[key]=value
assert entry.get('Icon')=='aihear'
assert '/opt/AIHear/aihear' in entry.get('Exec','') and '--no-sandbox' not in entry['Exec']
theme=Gtk.IconTheme.get_default();sizes=list(theme.get_icon_sizes('aihear'))
required=[16,32,48,64,128,256,512];assert set(required)<=set(sizes),f'Missing standard hicolor sizes: {sizes}'
icons=[]
for size in required:
    info=theme.lookup_icon('aihear',size,Gtk.IconLookupFlags.FORCE_SIZE);assert info is not None
    file=pathlib.Path(info.get_filename());assert file.is_file()
    provider=run(['dpkg-query','-S',str(file)]).strip();assert provider.startswith('aihear: ')
    pix=theme.load_icon('aihear',size,Gtk.IconLookupFlags.FORCE_SIZE)
    assert pix.get_width()==size and pix.get_height()==size
    destination=out/f'theme-{size}.png';pix.savev(str(destination),'png',[],[])
    icons.append(dict(size=size,resolved=str(file),provider=provider,installedSha256=digest(file),rendered=destination.name))
raw=run(['xprop','-id',window,'-f','_NET_WM_ICON','32c','_NET_WM_ICON'])
assert '=' in raw,'Owned window has no native icon'
values=[int(s.strip()) for s in raw.split('=',1)[1].split(',')]
offset=0;images=[]
while offset<len(values):
    assert offset+2<=len(values)
    width,height=values[offset:offset+2];assert 0<width<=2048 and 0<height<=2048
    pixels=values[offset+2:offset+2+width*height];assert len(pixels)==width*height
    images.append((width,height,pixels));offset+=2+width*height
width,height,pixels=max(images,key=lambda image:image[0]*image[1])
assert any(value>>24 for value in pixels) and len(set(pixels))>8,'Native icon is empty'
rgba=bytes(component for value in pixels for component in [(value>>16)&255,(value>>8)&255,value&255,(value>>24)&255])
data=GLib.Bytes.new(rgba);pix=GdkPixbuf.Pixbuf.new_from_bytes(data,GdkPixbuf.Colorspace.RGB,True,8,width,height,width*4)
destination=out/'native-window-icon.png';pix.savev(str(destination),'png',[],[])
report=dict(status='PASS_STANDARD_THEME_LOOKUP_AND_OWNED_NATIVE_ICON',pid=pid,window=window,windowClasses=classes,desktopFile=str(desktop),desktopSha256=digest(desktop),startupWMClass=entry.get('StartupWMClass'),themeSizes=sizes,icons=icons,nativeIcon=dict(width=width,height=height,file=destination.name,sha256=digest(destination)),scope='Real apt-installed package, GTK theme resolution and owned Xvfb native window icon. Images require visual review. Not a visible GNOME Dock/session association claim.')
(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
