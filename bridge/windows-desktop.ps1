# Local user input helper. The request is process-scoped JSON, never PowerShell code.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
function Write-Result($Result) { $Result | ConvertTo-Json -Depth 6 -Compress }

$phase = 'request'
try {
    $raw = [Environment]::GetEnvironmentVariable('JARVIS_DESKTOP_REQUEST', 'Process')
    [Environment]::SetEnvironmentVariable('JARVIS_DESKTOP_REQUEST', $null, 'Process')
    if ([string]::IsNullOrWhiteSpace($raw) -or $raw.Length -gt 16000) { throw 'Invalid request.' }
    $req = $raw | ConvertFrom-Json
    $raw = $null
    if ($req.op -notin @('check','windows','screenshot','type','press','mouse','scroll','focus','apps-search','apps-launch','site-open')) { throw 'Unknown request.' }
    if ($req.op -eq 'site-open') {
        $phase = 'browser'
        $uri = [Uri]::new([string]$req.url, [UriKind]::Absolute)
        if ($uri.Scheme -ne 'https' -or -not $uri.IsDefaultPort -or $uri.UserInfo -or
            $uri.Query -or $uri.Fragment -or $uri.HostNameType -ne [UriHostNameType]::Dns -or
            $uri.Host -notmatch '\.' -or $uri.Host -match '(^|\.)(local|localhost|internal|intranet|home\.arpa)$') {
            throw 'A public HTTPS site is required.'
        }
        # A single verified HTTPS URI goes to the Windows browser association,
        # never to cmd.exe or PowerShell interpretation.
        $start = New-Object System.Diagnostics.ProcessStartInfo
        $start.FileName = $uri.AbsoluteUri
        $start.UseShellExecute = $true
        [System.Diagnostics.Process]::Start($start) | Out-Null
        Write-Result @{ok=$true}
        exit 0
    }
    if ($req.op -in @('apps-search','apps-launch')) {
        $phase = 'catalog'
        if (-not (Get-Command Get-StartApps -ErrorAction SilentlyContinue)) {
            Write-Result @{ok=$false; code='catalog'}
            exit 0
        }
        $apps = @(Get-StartApps | Where-Object {
            $_.Name -and $_.Name.Length -le 180 -and $_.AppID -and $_.AppID.Length -le 255
        })
        if ($req.op -eq 'apps-search') {
            $query = ([string]$req.query).Trim()
            if ($query.Length -gt 100) { throw 'Search is too long.' }
            $exact = @($apps | Where-Object { $_.Name -eq $query } | Select-Object -First 15)
            $near = @($apps | Where-Object {
                $_.Name -ne $query -and $_.Name.IndexOf($query,[StringComparison]::OrdinalIgnoreCase) -ge 0
            } | Sort-Object Name | Select-Object -First 15)
            $matches = @(@($exact + $near) | Select-Object -First 15 | ForEach-Object {
                @{name=[string]$_.Name; id=[string]$_.AppID}
            })
            Write-Result @{ok=$true; apps=$matches}
            exit 0
        }
        $phase = 'launch'
        $id = [string]$req.id
        $name = [string]$req.name
        $entry = @($apps | Where-Object { $_.AppID -ceq $id -and $_.Name -ceq $name } | Select-Object -First 1)
        if ($entry.Count -ne 1) { Write-Result @{ok=$false; code='stale'}; exit 0 }
        # The catalog provides the ID; raw requests are never paths, shell
        # commands, URLs, or arguments to the target application.
        $shell = New-Object -ComObject Shell.Application
        $folder = $shell.Namespace('shell:AppsFolder')
        if ($null -eq $folder) { Write-Result @{ok=$false; code='launch'}; exit 0 }
        $item = $folder.ParseName([string]$entry[0].AppID)
        if ($null -eq $item) {
            $item = $folder.Items() | Where-Object { $_.Path -ceq $id } | Select-Object -First 1
        }
        if ($null -eq $item) { Write-Result @{ok=$false; code='stale'}; exit 0 }
        $item.InvokeVerb()
        Write-Result @{ok=$true}
        exit 0
    }
    $phase = 'compile'
    [Console]::Error.WriteLine('JARVIS_HELPER:compiling')
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class JarvisDesktop {
    public class Window {
        public string handle;
        public int pid;
        public string title;
    }
    [StructLayout(LayoutKind.Sequential)]
    public struct Point { public int X; public int Y; }
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct Mouse { public int dx, dy; public uint data, flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Sequential)]
    struct Key { public ushort vk, scan; public uint flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Explicit)]
    struct Payload {
        [FieldOffset(0)] public Mouse mouse;
        [FieldOffset(0)] public Key key;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Input { public int kind; public Payload payload; }
    delegate bool EnumProc(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] inputs, int size);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    public static void Dpi() {
        try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch (EntryPointNotFoundException) {}
        SetProcessDPIAware();
    }
    static int Pid(IntPtr window) {
        int pid;
        return GetWindowThreadProcessId(window, out pid) == 0 ? 0 : pid;
    }
    public static Window[] Windows() {
        var result = new List<Window>();
        EnumWindows(delegate(IntPtr window, IntPtr extra) {
            if (result.Count >= 30) return false;
            if (!IsWindowVisible(window) || window == GetShellWindow()) return true;
            var title = new StringBuilder(161);
            if (GetWindowText(window, title, title.Capacity) == 0) return true;
            int pid = Pid(window);
            if (pid != 0) result.Add(new Window {handle = window.ToInt64().ToString(), pid=pid, title=title.ToString()});
            return true;
        }, IntPtr.Zero);
        return result.ToArray();
    }
    public static string Focus(IntPtr window, int pid) {
        if (pid == 0 || Pid(window) != pid || !IsWindowVisible(window)) return "stale";
        if (GetForegroundWindow() != window) {
            if (IsIconic(window)) ShowWindowAsync(window, 9);
            SetForegroundWindow(window);
            for (int i = 0; i < 16 && GetForegroundWindow() != window; i++) Thread.Sleep(25);
        }
        return GetForegroundWindow() == window && Pid(window) == pid ? "ok" : "focus";
    }
    static bool Send(IntPtr window, Input[] events) {
        return GetForegroundWindow() == window && SendInput((uint)events.Length, events, Marshal.SizeOf(typeof(Input))) == events.Length;
    }
    static Input Keyboard(ushort vk, ushort scan, uint flags) {
        return new Input { kind=1, payload=new Payload { key=new Key { vk=vk, scan=scan, flags=flags } } };
    }
    static Input Pointer(uint flags, uint data=0) {
        return new Input { kind=0, payload=new Payload { mouse=new Mouse { flags=flags, data=data } } };
    }
    public static bool TypeText(IntPtr window, string text) {
        if (String.IsNullOrEmpty(text) || text.Length > 1000) return false;
        var events = new List<Input>();
        foreach (char c in text) {
            if (Char.IsControl(c)) return false;
            events.Add(Keyboard(0, c, 4));
            events.Add(Keyboard(0, c, 6));
        }
        return Send(window, events.ToArray());
    }
    public static bool Press(IntPtr window, int[] keys) {
        var allowed = new HashSet<int>(new int[] {8,9,13,16,17,27,32,33,34,35,36,37,38,39,40,65,67,70,76,83,84,86,87,90});
        if (keys.Length < 1 || keys.Length > 3) return false;
        var events = new List<Input>();
        foreach (int key in keys) {
            if (!allowed.Contains(key)) return false;
            events.Add(Keyboard((ushort)key, 0, key >= 33 && key <= 40 ? 1u : 0u));
        }
        for (int i = keys.Length - 1; i >= 0; i--) {
            int key = keys[i];
            events.Add(Keyboard((ushort)key, 0, key >= 33 && key <= 40 ? 3u : 2u));
        }
        return Send(window, events.ToArray());
    }
    public static string MouseAt(IntPtr window, int x, int y, string action) {
        var p = new Point { X=x, Y=y };
        Rect r;
        if (!GetClientRect(window, out r) || x < 0 || y < 0 || x >= r.Right || y >= r.Bottom) return "point";
        if (!ClientToScreen(window, ref p) || GetAncestor(WindowFromPoint(p), 2) != window) return "point";
        if (GetForegroundWindow() != window || !SetCursorPos(p.X, p.Y)) return "focus";
        if (action == "move") return "ok";
        if (action == "click") return Send(window, new Input[]{Pointer(2), Pointer(4)}) ? "ok" : "input";
        if (action == "double-click") return Send(window, new Input[]{Pointer(2), Pointer(4), Pointer(2), Pointer(4)}) ? "ok" : "input";
        if (action == "right-click") return Send(window, new Input[]{Pointer(8), Pointer(16)}) ? "ok" : "input";
        return "input";
    }
    public static string Scroll(IntPtr window, int amount) {
        Point p;
        if (amount == 0 || amount < -5 || amount > 5) return "input";
        if (!GetCursorPos(out p) || GetAncestor(WindowFromPoint(p), 2) != window) return "point";
        return Send(window, new Input[]{Pointer(0x800, unchecked((uint)(amount*120)))}) ? "ok" : "input";
    }
}
'@
    $phase = 'execute'
    [Console]::Error.WriteLine('JARVIS_HELPER:ready')
    if ($req.op -eq 'check') { Write-Result @{ok=$true}; exit 0 }

    [JarvisDesktop]::Dpi()
    if ($req.op -eq 'windows') {
        Write-Result @{ok=$true; windows=@([JarvisDesktop]::Windows())}
        exit 0
    }
    if ($req.op -eq 'screenshot') {
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $area = [System.Windows.Forms.SystemInformation]::VirtualScreen
        if ($area.Width -le 0 -or $area.Height -le 0 -or ([int64]$area.Width * $area.Height) -gt 60000000) { throw 'Screen unavailable.' }
        $dest = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'JARVIS\Screenshots'
        [System.IO.Directory]::CreateDirectory($dest) | Out-Null
        $path = Join-Path $dest ('screenshot-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8) + '.png')
        $bmp = New-Object System.Drawing.Bitmap($area.Width, $area.Height)
        $gfx = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $gfx.CopyFromScreen($area.Left, $area.Top, 0, 0, $area.Size)
            $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally { $gfx.Dispose(); $bmp.Dispose() }
        Write-Result @{ok=$true; path=$path}
        exit 0
    }
    if ($req.op -notin @('type','press','mouse','scroll','focus') -or $req.target.handle -notmatch '^\d+$') { throw 'Unknown request.' }
    $handle = [IntPtr]::new([long]$req.target.handle)
    $code = [JarvisDesktop]::Focus($handle, [int]$req.target.pid)
    if ($code -eq 'ok') {
        switch ($req.op) {
            'type' { if (-not [JarvisDesktop]::TypeText($handle, [string]$req.text)) { $code = 'input' } }
            'press' { if (-not [JarvisDesktop]::Press($handle, [int[]]$req.keys)) { $code = 'input' } }
            'mouse' { $code = [JarvisDesktop]::MouseAt($handle, [int]$req.x, [int]$req.y, [string]$req.action) }
            'scroll' { $code = [JarvisDesktop]::Scroll($handle, [int]$req.amount) }
        }
    }
    Write-Result @{ok=($code -eq 'ok'); code=$code}
} catch {
    Write-Result @{ok=$false; code=$phase}
}
