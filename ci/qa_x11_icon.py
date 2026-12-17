"""Read an entire native X11 CARDINAL icon property without xprop's output cap."""
import ctypes as C

def read_icon_property(window):
    x=C.CDLL('libX11.so.6')
    x.XOpenDisplay.argtypes=[C.c_char_p];x.XOpenDisplay.restype=C.c_void_p
    x.XInternAtom.argtypes=[C.c_void_p,C.c_char_p,C.c_int];x.XInternAtom.restype=C.c_ulong
    x.XGetWindowProperty.argtypes=[C.c_void_p,C.c_ulong,C.c_ulong,C.c_long,C.c_long,C.c_int,C.c_ulong,C.POINTER(C.c_ulong),C.POINTER(C.c_int),C.POINTER(C.c_ulong),C.POINTER(C.c_ulong),C.POINTER(C.POINTER(C.c_ubyte))]
    x.XFree.argtypes=[C.c_void_p];x.XCloseDisplay.argtypes=[C.c_void_p]
    display=x.XOpenDisplay(None);assert display,'No owned X11 display'
    data=C.POINTER(C.c_ubyte)()
    try:
        atom=x.XInternAtom(display,b'_NET_WM_ICON',1);cardinal=x.XInternAtom(display,b'CARDINAL',1)
        assert atom and cardinal,'Native icon property absent'
        actual=C.c_ulong();fmt=C.c_int();items=C.c_ulong();remaining=C.c_ulong()
        assert x.XGetWindowProperty(display,window,atom,0,0,0,cardinal,C.byref(actual),C.byref(fmt),C.byref(items),C.byref(remaining),C.byref(data))==0
        if data:x.XFree(data);data=C.POINTER(C.c_ubyte)()
        assert actual.value==cardinal and fmt.value==32 and 0<remaining.value<=16*1024*1024,'Invalid or excessive native icon property'
        length=(remaining.value+3)//4
        assert x.XGetWindowProperty(display,window,atom,0,length,0,cardinal,C.byref(actual),C.byref(fmt),C.byref(items),C.byref(remaining),C.byref(data))==0
        assert actual.value==cardinal and fmt.value==32 and remaining.value==0 and bool(data),'Incomplete native icon property'
        return [value & 0xffffffff for value in C.cast(data,C.POINTER(C.c_ulong))[:items.value]]
    finally:
        if data:x.XFree(data)
        x.XCloseDisplay(display)
