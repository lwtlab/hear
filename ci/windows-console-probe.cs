using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
public class HearOwnedConsoleProbe {
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] public struct Entry {public uint size,usage,pid;public UIntPtr heap;public uint module,threads,parent;public int priority;public uint flags;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)]public string name;}
 [DllImport("kernel32.dll",SetLastError=true)]public static extern IntPtr CreateToolhelp32Snapshot(uint flags,uint pid);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]public static extern bool Process32FirstW(IntPtr snapshot,ref Entry entry);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]public static extern bool Process32NextW(IntPtr snapshot,ref Entry entry);
 [DllImport("kernel32.dll")]public static extern bool CloseHandle(IntPtr handle);
 [DllImport("kernel32.dll")]public static extern bool FreeConsole();
 [DllImport("kernel32.dll",SetLastError=true)]public static extern bool AttachConsole(uint pid);
 [DllImport("kernel32.dll")]public static extern IntPtr GetConsoleWindow();
 public static int Main(string[] args){
  if(args.Length!=3)return 2;
  int parentId=int.Parse(args[0]);string root=Path.GetFullPath(args[1]).TrimEnd('\\')+"\\";
  using(var parent=Process.GetProcessById(parentId)){
   if(!String.Equals(parent.MainModule.FileName,Path.Combine(root,"AIHear.exe"),StringComparison.OrdinalIgnoreCase))return 3;
   DateTime parentStart=parent.StartTime;var rows=new StringBuilder();
   IntPtr snapshot=CreateToolhelp32Snapshot(2,0);if(snapshot==new IntPtr(-1))return 4;
   try{var entry=new Entry();entry.size=(uint)Marshal.SizeOf(entry);
    if(Process32FirstW(snapshot,ref entry))do{
     if(entry.parent!=(uint)parentId || entry.name=="AIHear.exe")continue;
     try{using(var child=Process.GetProcessById((int)entry.pid)){
      string path=child.MainModule.FileName;if(!path.StartsWith(root,StringComparison.OrdinalIgnoreCase))continue;
      DateTime before=child.StartTime;FreeConsole();bool attached=AttachConsole(entry.pid);int error=attached?0:Marshal.GetLastWin32Error();long window=attached?GetConsoleWindow().ToInt64():0;FreeConsole();
      bool alive=false;try{using(var after=Process.GetProcessById((int)entry.pid))alive=after.StartTime==before && String.Equals(after.MainModule.FileName,path,StringComparison.OrdinalIgnoreCase);}catch(ArgumentException){}
      if(rows.Length>0)rows.Append(',');rows.Append("{\"name\":\"").Append(Path.GetFileName(path)).Append("\",\"pid\":").Append(entry.pid).Append(",\"consoleAttached\":").Append(attached?"true":"false").Append(",\"attachError\":").Append(error).Append(",\"consoleWindow\":").Append(window).Append(",\"ownedProcessStillAlive\":").Append(alive?"true":"false").Append(",\"noVisibleConsoleWindow\":").Append(alive && window==0 && (attached || error==6)?"true":"false").Append('}');
     }}catch(ArgumentException){}
    }while(Process32NextW(snapshot,ref entry));
   }finally{CloseHandle(snapshot);FreeConsole();}
   parent.Refresh();if(parent.HasExited||parent.StartTime!=parentStart)return 5;
   File.WriteAllText(args[2],"{\"parentPid\":"+parentId+",\"children\":["+rows+"],\"appMutated\":false,\"recordedAt\":\""+DateTime.UtcNow.ToString("o")+"\"}");return 0;
  }
 }
}
