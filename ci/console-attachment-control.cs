using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Runtime.InteropServices;
public class HearOwnedConsoleControl {
 [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
 [DllImport("kernel32.dll")] public static extern bool FreeConsole();
 [DllImport("kernel32.dll",SetLastError=true)] public static extern bool AttachConsole(uint processId);
 public static int Main(string[] args){
  if(args.Length==1 && args[0]=="--child"){
   new Thread(()=>{Thread.Sleep(30000);Environment.Exit(3);}){IsBackground=true}.Start();
   Console.WriteLine(GetConsoleWindow().ToInt64()); Console.Out.Flush();
   return Console.ReadLine()=="quit"?0:2;
  }
  if(args.Length!=1) return 4;
  string result="["; int i=0;
  foreach(bool noWindow in new bool[]{false,true}){
   var start=new ProcessStartInfo(typeof(HearOwnedConsoleControl).Assembly.Location,"--child"){UseShellExecute=false,CreateNoWindow=noWindow,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
   using(var child=Process.Start(start)){
    var childWindow=long.Parse(child.StandardOutput.ReadLine());
    FreeConsole(); bool attached=AttachConsole((uint)child.Id); int error=attached?0:Marshal.GetLastWin32Error();long parentWindow=GetConsoleWindow().ToInt64();FreeConsole();
    child.StandardInput.WriteLine("quit");child.StandardInput.Close();
    if(!child.WaitForExit(5000)){child.Kill();return 5;}
    if(i++>0)result+=",";
    result+="{\"createNoWindow\":"+noWindow.ToString().ToLowerInvariant()+",\"childWindow\":"+childWindow+",\"attached\":"+attached.ToString().ToLowerInvariant()+",\"attachError\":"+error+",\"attachedWindow\":"+parentWindow+",\"exitCode\":"+child.ExitCode+"}";
   }
  }
  File.WriteAllText(args[0],result+"]");return 0;
 }
}
