"""Operate one owned GTK Save File dialog through AT-SPI on private Xvfb."""
import os,sys,json,pathlib,time
import gi
gi.require_version('Atspi','2.0')
from gi.repository import Atspi
pid=int(sys.argv[1]);destination=pathlib.Path(sys.argv[2]).resolve()
assert os.environ.get('XAUTHORITY','').find('/xvfb-run.')>=0
assert int(os.environ['DISPLAY'][1:].split('.')[0])>=90
assert pathlib.Path('/proc',str(pid)).stat().st_uid==os.getuid()
assert destination.parent.is_dir() and not destination.exists()
assert '/qa-upgrade-results/exports/' in str(destination)
if hasattr(Atspi,'set_timeout'):Atspi.set_timeout(3000,3000)

def walk(node,inside=False,depth=0):
 if depth>35:return
 try:
  name=node.get_name() or '';role=node.get_role_name()
  inside=inside or name.casefold()=='save file' or role=='file chooser'
  if inside:yield node,name,role
  for i in range(min(node.get_child_count(),1000)):
   child=node.get_child_at_index(i)
   if child is not None:yield from walk(child,inside,depth+1)
 except Exception:return

def elements():
 desktop=Atspi.get_desktop(0);result=[]
 for i in range(desktop.get_child_count()):
  app=desktop.get_child_at_index(i)
  if app and app.get_process_id()==pid:result.extend(walk(app))
 return result

def visible(node):return node.get_state_set().contains(Atspi.StateType.SHOWING)
end=time.monotonic()+10;items=[]
while time.monotonic()<end:
 items=elements()
 entries=[(n,name,role) for n,name,role in items if visible(n) and n.get_state_set().contains(Atspi.StateType.EDITABLE)]
 preferred=[e for e in entries if e[1].strip('_: ').casefold()=='name']
 if len(preferred)==1:entries=preferred
 if len(entries)==1:break
 time.sleep(.1)
assert len(entries)==1,{'message':'Expected one owned visible filename entry','entries':[(n,r) for _,n,r in entries]}
entry,label,role=entries[0];editable=entry.get_editable_text_iface();assert editable is not None
assert editable.set_text_contents(str(destination))
assert entry.get_text_iface().get_text(0,-1)==str(destination),'Native filename differs after editing'
buttons=[]
while time.monotonic()<end:
 buttons=[(n,name,r) for n,name,r in elements() if name.replace('_','').casefold()=='save' and r in ['push button','button'] and visible(n) and n.get_state_set().contains(Atspi.StateType.ENABLED)]
 if len(buttons)==1:break
 time.sleep(.1)
assert len(buttons)==1,'Expected one owned visible enabled Save button'
button,name,button_role=buttons[0];action=button.get_action_iface();assert action is not None
names=[action.get_action_name(i) for i in range(action.get_n_actions())]
choices=[i for i,n in enumerate(names) if n.casefold() in ['click','press','activate']]
assert len(choices)==1 or len(names)==1,names
index=choices[0] if choices else 0
assert action.do_action(index),'Native Save action was rejected'
print(json.dumps({'pid':pid,'filename':destination.name,'entry':label,'entryRole':role,'button':name,'buttonRole':button_role,'action':names[index]}))
