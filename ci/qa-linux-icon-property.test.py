"""Real X11 regression for large icon properties; run only on a private xvfb-run."""
import ctypes as C,os,subprocess,sys
from qa_x11_icon import read_icon_property
assert '/xvfb-run.' in os.environ.get('XAUTHORITY','')
assert int(os.environ['DISPLAY'][1:].split('.')[0])>=90
x=C.CDLL('libX11.so.6')
x.XOpenDisplay.argtypes=[C.c_char_p];x.XOpenDisplay.restype=C.c_void_p
x.XDefaultRootWindow.argtypes=[C.c_void_p];x.XDefaultRootWindow.restype=C.c_ulong
x.XCreateSimpleWindow.argtypes=[C.c_void_p,C.c_ulong,C.c_int,C.c_int,C.c_uint,C.c_uint,C.c_uint,C.c_ulong,C.c_ulong];x.XCreateSimpleWindow.restype=C.c_ulong
x.XInternAtom.argtypes=[C.c_void_p,C.c_char_p,C.c_int];x.XInternAtom.restype=C.c_ulong
x.XChangeProperty.argtypes=[C.c_void_p,C.c_ulong,C.c_ulong,C.c_ulong,C.c_int,C.c_int,C.POINTER(C.c_ubyte),C.c_int]
x.XSync.argtypes=[C.c_void_p,C.c_int];x.XDestroyWindow.argtypes=[C.c_void_p,C.c_ulong];x.XCloseDisplay.argtypes=[C.c_void_p]
d=x.XOpenDisplay(None);assert d;w=x.XCreateSimpleWindow(d,x.XDefaultRootWindow(d),0,0,16,16,0,0,0)
try:
    for sizes in [[16],[512],[16,512]]:
        expected=[]
        for size in sizes:expected.extend([size,size]+[0xff000000+(i%0xffffff) for i in range(size*size)])
        data=(C.c_ulong*len(expected))(*expected)
        x.XChangeProperty(d,w,x.XInternAtom(d,b'_NET_WM_ICON',0),x.XInternAtom(d,b'CARDINAL',0),32,0,C.cast(data,C.POINTER(C.c_ubyte)),len(expected));x.XSync(d,0)
        if '--old-reader' in sys.argv:
            raw=subprocess.check_output(['xprop','-id',hex(w),'-f','_NET_WM_ICON','32c','_NET_WM_ICON'],text=True)
            actual=[int(s.strip()) for s in raw.split('=',1)[1].split(',')]
        else:actual=read_icon_property(w)
        assert actual==expected,f'Incomplete native property: sizes={sizes}, got={len(actual)}, expected={len(expected)}'
    print('PASS real X11 16px/512px/multi-image complete icon property, exact pixel order')
finally:x.XDestroyWindow(d,w);x.XCloseDisplay(d)
