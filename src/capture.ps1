# Print Screen release is the only automatic capture trigger. No clipboard access.
# Capture only the visible foreground EU client area, never a desktop bitmap.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class GameWindow {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left,Top,Right,Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X,Y; }
  private delegate IntPtr KeyboardProc(int code, IntPtr msg, IntPtr data);
  [StructLayout(LayoutKind.Sequential)] private struct MSG {
    public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam;
    public uint time; public POINT pt; public uint lPrivate;
  }
  [DllImport("user32.dll", SetLastError=true)] private static extern IntPtr SetWindowsHookEx(int type, KeyboardProc fn, IntPtr module, uint thread);
  [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr msg, IntPtr data);
  [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hook);
  [DllImport("user32.dll")] private static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
  [DllImport("user32.dll")] private static extern bool TranslateMessage(ref MSG msg);
  [DllImport("user32.dll")] private static extern IntPtr DispatchMessage(ref MSG msg);
  [DllImport("kernel32.dll", CharSet=CharSet.Auto)] private static extern IntPtr GetModuleHandle(string name);
  public sealed class Trigger { public IntPtr Handle; public long Stamp; }
  private static readonly Queue<Trigger> requests = new Queue<Trigger>();
  private static readonly ManualResetEvent ready = new ManualResetEvent(false);
  private static readonly KeyboardProc callback = OnKey;
  private static IntPtr hook;
  private static long last = -1;
  private static int dropped;
  private static IntPtr OnKey(int code, IntPtr msg, IntPtr data) {
    // Print Screen may be delivered only as a key-up. Ignore every other key,
    // key-down/auto-repeat events, and injected events. Never suppress input.
    if (code >= 0 && (msg.ToInt64()==0x101 || msg.ToInt64()==0x105) && Marshal.ReadInt32(data)==0x2c && (Marshal.ReadInt32(data,8)&0x10)==0) {
      long now=Stopwatch.GetTimestamp();
      if (last<0 || (now-last)*1000.0/Stopwatch.Frequency>=200) {
        last=now;
        lock(requests) {
          if(requests.Count>=4) dropped++;
          else requests.Enqueue(new Trigger { Handle=GetForegroundWindow(), Stamp=now });
        }
      }
    }
    return CallNextHookEx(hook,code,msg,data);
  }
  public static bool StartTrigger() {
    Thread thread=new Thread(delegate() {
      try {
        hook=SetWindowsHookEx(13,callback,GetModuleHandle(null),0);
        ready.Set();
        if(hook==IntPtr.Zero) return;
        MSG msg;
        while(GetMessage(out msg,IntPtr.Zero,0,0)>0) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
      } finally { if(hook!=IntPtr.Zero) UnhookWindowsHookEx(hook); ready.Set(); }
    });
    thread.IsBackground=true; thread.Start();
    return ready.WaitOne(5000) && hook!=IntPtr.Zero;
  }
  public static Trigger NextTrigger() { lock(requests) { return requests.Count==0 ? null : requests.Dequeue(); } }
  public static int TakeDropped() { lock(requests) { int n=dropped; dropped=0; return n; } }
  public static double AgeMs(Trigger t) { return (Stopwatch.GetTimestamp()-t.Stamp)*1000.0/Stopwatch.Frequency; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder s,int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h,out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h,ref POINT p);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
}
'@
try { if (-not [GameWindow]::SetProcessDpiAwarenessContext([IntPtr](-4))) { [void][GameWindow]::SetProcessDPIAware() } } catch { [void][GameWindow]::SetProcessDPIAware() }
function Get-GameClient {
  $hwnd = [GameWindow]::GetForegroundWindow()
  if ($hwnd -eq [IntPtr]::Zero -or [GameWindow]::IsIconic($hwnd)) { return $null }
  $title = New-Object Text.StringBuilder 512
  [void][GameWindow]::GetWindowText($hwnd,$title,$title.Capacity)
  # Match the game client, not the launcher, browser, or another application.
  if ($title.ToString() -notmatch '^Entropia Universe Client(?:\s|$)') { return $null }
  [uint32]$gamePid=0
  [void][GameWindow]::GetWindowThreadProcessId($hwnd,[ref]$gamePid)
  $process=Get-Process -Id $gamePid -ErrorAction SilentlyContinue
  if (-not $process -or $process.ProcessName -notmatch '^Entropia(?:Universe|Client|UniverseClient)?(?:[_-]?(?:x64|64))?$') { return $null }
  $rect=New-Object GameWindow+RECT; $point=New-Object GameWindow+POINT
  if (-not [GameWindow]::GetClientRect($hwnd,[ref]$rect) -or -not [GameWindow]::ClientToScreen($hwnd,[ref]$point)) { return $null }
  $w=$rect.Right-$rect.Left; $h=$rect.Bottom-$rect.Top
  if($w -lt 320 -or $h -lt 240 -or ([long]$w*$h) -gt 30000000){return $null}
  $bounds=[Drawing.Rectangle]::new($point.X,$point.Y,$w,$h)
  # Reject partly off-screen or spanning monitors rather than guessing coordinates.
  $monitor=[Windows.Forms.Screen]::AllScreens | Where-Object {$_.Bounds.Contains($bounds)} | Select-Object -First 1
  if(-not $monitor){return $null}
  return @{ Handle=$hwnd; Bounds=$bounds }
}
if(-not [GameWindow]::StartTrigger()){[Console]::WriteLine('HOOK_ERROR');exit 1}
[Console]::WriteLine('READY')
while($true){
  $trigger=[GameWindow]::NextTrigger()
  if([GameWindow]::TakeDropped() -gt 0){[Console]::WriteLine('MISSED')}
  if(-not $trigger){Start-Sleep -Milliseconds 15;continue}
  # Never capture a later page for an old key press.
  if([GameWindow]::AgeMs($trigger) -gt 350){[Console]::WriteLine('MISSED');continue}
  try {
    $game=Get-GameClient
    if(-not $game -or $game.Handle -ne $trigger.Handle){[Console]::WriteLine('IGNORED');continue}
    $b=$game.Bounds
    [Console]::WriteLine('CAPTURE_STARTED')
    $bitmap=$null;$graphics=$null;$ms=$null
    try {
      $bitmap=[Drawing.Bitmap]::new($b.Width,$b.Height,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $graphics=[Drawing.Graphics]::FromImage($bitmap)
      $ms=New-Object IO.MemoryStream
      if([GameWindow]::AgeMs($trigger) -gt 350){[Console]::WriteLine('MISSED');continue}
      $graphics.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size,[Drawing.CopyPixelOperation]::SourceCopy)
      $after=Get-GameClient
      if(-not $after -or $after.Handle -ne $game.Handle -or -not $after.Bounds.Equals($b)){[Console]::WriteLine('IGNORED');continue}
      # Acknowledge actual pixel capture before PNG encoding/transfer and OCR.
      [Console]::WriteLine('CAPTURED')
      $bitmap.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
      [Console]::WriteLine('FRAME '+[Convert]::ToBase64String($ms.ToArray()))
    } finally {if($graphics){$graphics.Dispose()};if($bitmap){$bitmap.Dispose()};if($ms){$ms.Dispose()}}
  } catch { [Console]::WriteLine('CAPTURE_ERROR') }
}
