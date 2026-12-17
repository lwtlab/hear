param([Parameter(Mandatory=$true)][int]$AppPid,[Parameter(Mandatory=$true)][string]$Executable,[Parameter(Mandatory=$true)][string]$OwnedProfileDir,[Parameter(Mandatory=$true)][string]$Destination,[Parameter(Mandatory=$true)][string]$Screenshot)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:GITHUB_RUN_ID -notmatch '^\d+$'){throw 'Fresh CI runner required'}
if(-not $OwnedProfileDir.Contains('qa-results') -or -not $Destination.Contains('qa-results')){throw 'Owned test profile and export required'}
$owner=Get-CimInstance Win32_Process -Filter "ProcessId=$AppPid"
if(-not $owner -or $owner.ExecutablePath -ine $Executable -or -not $owner.CommandLine.Contains($OwnedProfileDir)){throw 'Exact owned app identity mismatch'}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class HearNativeExportWindow {
 public delegate bool EnumWindow(IntPtr window,IntPtr parameter);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumWindow callback,IntPtr parameter);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr window,StringBuilder name,int count);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr window);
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
$edits=$dialog.FindAll([System.Windows.Automation.TreeScope]::Descendants,(New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Edit)))
$fields=@();$filename=@()
foreach($edit in $edits){
 $value=@{name=$edit.Current.Name;automationId=$edit.Current.AutomationId;enabled=$edit.Current.IsEnabled};$fields+=$value
 if($edit.Current.IsEnabled -and ($edit.Current.AutomationId -eq '1001' -or $edit.Current.Name -match '^File name\s*:?$')){$filename+=,$edit}
}
if($filename.Count -ne 1){throw ('Unique native filename field missing: '+($fields|ConvertTo-Json -Compress))}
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
$pattern=$filename[0].GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
if($pattern.Current.IsReadOnly){throw 'Native filename field is read only'}
$pattern.SetValue($Destination)
$buttons=$dialog.FindAll([System.Windows.Automation.TreeScope]::Descendants,(New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)))
$save=@($buttons|Where-Object{$_.Current.IsEnabled -and ($_.Current.AutomationId -eq '1' -or $_.Current.Name -eq 'Save')})
if($save.Count -ne 1){throw 'Unique native Save button missing'}
$save[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
@{status='PASS_NATIVE_FILENAME_AND_SAVE_INVOKE';pid=$AppPid;dialogHandle=$handle.ToInt64();dialogName=$dialogName;filenameControl=$fields;destination=$Destination;screenshot=$Screenshot;interaction='Real Win32 IFileDialog UIAutomation ValuePattern and Save InvokePattern; no dialog bypass or clipboard'}|ConvertTo-Json -Compress -Depth 7
