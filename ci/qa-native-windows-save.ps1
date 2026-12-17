param([Parameter(Mandatory=$true)][int]$AppPid,[Parameter(Mandatory=$true)][string]$Executable,[Parameter(Mandatory=$true)][string]$OwnedProfileDir,[Parameter(Mandatory=$true)][string]$Destination,[Parameter(Mandatory=$true)][string]$Screenshot)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:GITHUB_RUN_ID -notmatch '^\d+$'){throw 'Fresh CI runner required'}
if(-not $OwnedProfileDir.Contains('qa-results') -or -not $Destination.Contains('qa-results')){throw 'Owned test profile and export required'}
$owner=Get-CimInstance Win32_Process -Filter "ProcessId=$AppPid"
if(-not $owner -or $owner.ExecutablePath -ine $Executable -or -not $owner.CommandLine.Contains($OwnedProfileDir)){throw 'Exact owned app identity mismatch'}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class HearNativeExportWindow {
 public delegate bool EnumWindow(IntPtr window,IntPtr parameter);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumWindow callback,IntPtr parameter);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr window,StringBuilder name,int count);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr window);
 [DllImport("user32.dll")]public static extern bool IsChild(IntPtr parent,IntPtr child);
 [DllImport("user32.dll")]public static extern int GetDlgCtrlID(IntPtr window);
 [StructLayout(LayoutKind.Sequential)]public struct GuiThreadInfo{public uint cbSize,flags;public IntPtr active,focus,capture,menuOwner,moveSize,caret;public int left,top,right,bottom;}
 [DllImport("user32.dll")]public static extern bool GetGUIThreadInfo(uint thread,out GuiThreadInfo info);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW")]public static extern IntPtr ReadText(IntPtr window,uint message,IntPtr wParam,StringBuilder text,uint flags,uint timeout,out IntPtr result);
 [DllImport("user32.dll",SetLastError=true)]public static extern bool PostMessage(IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr window);
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
}
'@
$deadline=[DateTime]::UtcNow.AddSeconds(30);$dialog=$null;$handle=[IntPtr]::Zero
while([DateTime]::UtcNow -lt $deadline -and -not $dialog){
 $script:ownedDialogs=New-Object System.Collections.Generic.List[System.IntPtr]
 $callback=[HearNativeExportWindow+EnumWindow]{param($window,$unused)
  [uint32]$process=0;[void][HearNativeExportWindow]::GetWindowThreadProcessId($window,[ref]$process)
  if($process -eq $AppPid -and [HearNativeExportWindow]::IsWindowVisible($window)){
   $name=New-Object System.Text.StringBuilder 256;[void][HearNativeExportWindow]::GetClassName($window,$name,256)
   if($name.ToString() -eq '#32770'){$script:ownedDialogs.Add($window)}
  };return $true
 }
 [void][HearNativeExportWindow]::EnumWindows($callback,[IntPtr]::Zero)
 if($script:ownedDialogs.Count -gt 1){throw 'Ambiguous owned native dialog'}
 if($script:ownedDialogs.Count -eq 1){$handle=$script:ownedDialogs[0];$dialog=[System.Windows.Automation.AutomationElement]::FromHandle($handle)}
 if(-not $dialog){Start-Sleep -Milliseconds 150}
}
if(-not $dialog){throw 'Owned native Save dialog not found'}
if($dialog.Current.ProcessId -ne $AppPid){throw 'Native dialog owner changed'}
$dialogName=$dialog.Current.Name
[void][HearNativeExportWindow]::SetForegroundWindow($handle)
Start-Sleep -Milliseconds 200
if([HearNativeExportWindow]::GetForegroundWindow() -ne $handle){throw 'Owned Save dialog is not foreground; no screenshot captured'}
# Fresh Windows runners may expose native Edit/Button HWNDs as generic UIA
# Panes. Identify the exact native classes/IDs, never an arbitrary writable Pane.
$fieldDeadline=[DateTime]::UtcNow.AddSeconds(30);$filename=@();$save=@();$fields=@();$controls=@()
while([DateTime]::UtcNow -lt $fieldDeadline){
 $elements=$dialog.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
 $fields=@();$edits=@();$saves=@();$controls=@()
 foreach($element in $elements){
  $current=$element.Current
  $item=@{name=$current.Name;automationId=$current.AutomationId;enabled=$current.IsEnabled;controlType=$current.ControlType.ProgrammaticName;className=$current.ClassName;nativeHandle=$current.NativeWindowHandle}
  $controls+=$item
  if($current.ClassName -eq 'Edit' -and $current.AutomationId -eq '1001'){$fields+=$item;if($current.IsEnabled){$edits+=,$element}}
  if($current.ClassName -eq 'Button' -and $current.AutomationId -eq '1' -and $current.Name -eq 'Save' -and $current.IsEnabled){$saves+=,$element}
 }
 if($edits.Count -gt 1 -or $saves.Count -gt 1){throw 'Ambiguous native filename or Save controls'}
 if($edits.Count -eq 1 -and $saves.Count -eq 1){$filename=$edits;$save=$saves;break}
 Start-Sleep -Milliseconds 200
}
# Capture only this exact owned foreground dialog, including failed selectors.
@{dialogName=$dialogName;pid=$AppPid;dialogHandle=$handle.ToInt64();fields=$fields;controls=$controls;filenameMatches=$filename.Count}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath ([System.IO.Path]::ChangeExtension($Screenshot,'.json')) -Encoding UTF8
if($dialog.Current.ProcessId -ne $AppPid -or [HearNativeExportWindow]::GetForegroundWindow() -ne $handle){throw 'Owned dialog identity or foreground changed before screenshot'}
$bounds=$dialog.Current.BoundingRectangle
if($bounds.Width -le 0 -or $bounds.Height -le 0 -or $bounds.Width -gt 4096 -or $bounds.Height -gt 4096){throw 'Invalid native dialog bounds'}
$bitmap=New-Object System.Drawing.Bitmap ([int]$bounds.Width),([int]$bounds.Height)
$graphics=[System.Drawing.Graphics]::FromImage($bitmap)
try{
 $graphics.CopyFromScreen([int]$bounds.Left,[int]$bounds.Top,0,0,$bitmap.Size)
 $colors=New-Object System.Collections.Generic.HashSet[int]
 for($x=0;$x -lt $bitmap.Width;$x+=[Math]::Max(1,[int]($bitmap.Width/20))){for($y=0;$y -lt $bitmap.Height;$y+=[Math]::Max(1,[int]($bitmap.Height/20))){[void]$colors.Add($bitmap.GetPixel($x,$y).ToArgb())}}
 if($colors.Count -lt 5){throw 'Native dialog screenshot is blank or inaccessible; do not claim visible UI'}
 $bitmap.Save($Screenshot,[System.Drawing.Imaging.ImageFormat]::Png)
}finally{$graphics.Dispose();$bitmap.Dispose()}
if($filename.Count -ne 1){throw ('Unique native filename field missing after initialization: '+($fields|ConvertTo-Json -Compress))}
if($save.Count -ne 1){throw 'Unique native Save button missing'}
function Assert-OwnedControl([System.Windows.Automation.AutomationElement]$element,[string]$expectedClass,[int]$expectedId){
 $control=[IntPtr]$element.Current.NativeWindowHandle
 [uint32]$controlPid=0;[void][HearNativeExportWindow]::GetWindowThreadProcessId($control,[ref]$controlPid)
 $class=New-Object System.Text.StringBuilder 256;[void][HearNativeExportWindow]::GetClassName($control,$class,256)
 if($control -eq [IntPtr]::Zero -or $controlPid -ne $AppPid -or -not [HearNativeExportWindow]::IsChild($handle,$control) -or $class.ToString() -ne $expectedClass -or [HearNativeExportWindow]::GetDlgCtrlID($control) -ne $expectedId){throw 'Exact owned native control identity mismatch'}
 return $control
}
$editHandle=Assert-OwnedControl $filename[0] 'Edit' 1001
$saveHandle=Assert-OwnedControl $save[0] 'Button' 1
# WM_SETTEXT changes the visible text but IFileDialog can retain its cached
# original filename. Send actual keystrokes only after proving focus belongs to
# this exact owned Edit HWND; then Tab commits the shell provider's edit binding.
# Do not call UIA SetFocus on a generic Pane. IFileDialog opens with the
# filename selected; prove its actual Win32 focus before sending any key.
$focusInfo=New-Object HearNativeExportWindow+GuiThreadInfo
$focusInfo.cbSize=[Runtime.InteropServices.Marshal]::SizeOf([type][HearNativeExportWindow+GuiThreadInfo])
if(-not [HearNativeExportWindow]::GetGUIThreadInfo(0,[ref]$focusInfo) -or $focusInfo.focus -ne $editHandle -or [HearNativeExportWindow]::GetForegroundWindow() -ne $handle){throw 'Exact owned filename edit does not have keyboard focus; no input sent'}
if($Destination -match '[+^%~(){}\[\]]'){throw 'Destination contains unescaped SendKeys syntax; no input sent'}
[System.Windows.Forms.SendKeys]::SendWait('^a')
[System.Windows.Forms.SendKeys]::SendWait($Destination)
[System.Windows.Forms.SendKeys]::SendWait('{TAB}')
[IntPtr]$messageResult=[IntPtr]::Zero
$readBack=New-Object System.Text.StringBuilder 32768
if([HearNativeExportWindow]::ReadText($editHandle,0x000D,[IntPtr]32768,$readBack,2,5000,[ref]$messageResult) -eq [IntPtr]::Zero -or $readBack.ToString() -cne $Destination){throw 'Native typed filename readback mismatch'}
if(-not [HearNativeExportWindow]::PostMessage($saveHandle,0x00F5,[IntPtr]::Zero,[IntPtr]::Zero)){throw 'Native Save BM_CLICK failed'}
@{status='PASS_NATIVE_FILENAME_AND_SAVE_CLICK';pid=$AppPid;dialogHandle=$handle.ToInt64();dialogName=$dialogName;filenameControl=$fields;editHandle=$editHandle.ToInt64();saveHandle=$saveHandle.ToInt64();destination=$Destination;filenameReadbackMatched=$true;screenshot=$Screenshot;interaction='Verified foreground/focus on exact owned Edit1001, real Ctrl+A/type/Tab keystrokes, WM_GETTEXT readback and Button1 BM_CLICK; actual IFileDialog Save, no dialog bypass or clipboard'}|ConvertTo-Json -Compress -Depth 7
