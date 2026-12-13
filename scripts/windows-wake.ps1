[CmdletBinding()]
param([ValidateSet('Enable','Disable','Listen','Check')][string]$Action = 'Listen')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$eventName = 'Local\JARVIS.Wake.Stop.' + $sid
$startup = [Environment]::GetFolderPath([Environment+SpecialFolder]::Startup)
$linkPath = Join-Path $startup 'JARVIS Wake.lnk'
$psPath = Join-Path $PSHOME 'powershell.exe'
$listenArgs = '-NoLogo -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "' +
    $PSCommandPath + '" -Action Listen'

function Signal-Stop {
    try {
        $event = [Threading.EventWaitHandle]::OpenExisting($eventName)
        try { [void]$event.Set() } finally { $event.Dispose() }
    } catch [Threading.WaitHandleCannotBeOpenedException] { }
}

if ($Action -eq 'Disable') {
    if (Test-Path -LiteralPath $linkPath) { Remove-Item -LiteralPath $linkPath }
    Signal-Stop
    Write-Host 'JARVIS Wake disabled at sign-in. The existing HUD, if open, is unchanged.'
    return
}

Add-Type -AssemblyName System.Windows.Forms,System.Drawing,System.Speech
$refs = @([System.Speech.Recognition.SpeechRecognitionEngine].Assembly.Location, [System.Linq.Enumerable].Assembly.Location, [System.Uri].Assembly.Location)
Add-Type -ReferencedAssemblies $refs -TypeDefinition @'
using System;
using System.Linq;
using System.Speech.Recognition;
using System.Threading;

public sealed class JarvisWakeRecognizer : IDisposable {
    private const string Phrase = "wake up Jarvis";
    private SpeechRecognitionEngine engine;
    private int heard;
    private string fault;
    public string Fault { get { return Volatile.Read(ref fault); } }

    public static RecognizerInfo FindEnglish() {
        return SpeechRecognitionEngine.InstalledRecognizers()
            .Where(r => r.Culture.TwoLetterISOLanguageName == "en")
            .OrderByDescending(r => r.Culture.Equals(System.Globalization.CultureInfo.CurrentUICulture))
            .FirstOrDefault();
    }

    public JarvisWakeRecognizer() {
        RecognizerInfo info = FindEnglish();
        if (info == null) throw new InvalidOperationException(
            "No Windows desktop English speech recognizer. Install English Speech in Windows Settings.");
        engine = new SpeechRecognitionEngine(info);
        try {
            GrammarBuilder phrase = new GrammarBuilder();
            phrase.Culture = info.Culture;
            phrase.Append(Phrase);
            engine.LoadGrammar(new Grammar(phrase));
            engine.SpeechRecognized += (s, e) => {
                if (e.Result.Confidence >= 0.72f &&
                    String.Equals(e.Result.Text, Phrase, StringComparison.OrdinalIgnoreCase))
                    Interlocked.Exchange(ref heard, 1);
            };
            engine.RecognizeCompleted += (s, e) => {
                if (!e.Cancelled)
                    Volatile.Write(ref fault, e.Error == null ? "Microphone stopped." : "Microphone unavailable.");
            };
            engine.SetInputToDefaultAudioDevice();
            engine.RecognizeAsync(RecognizeMode.Multiple);
        } catch {
            engine.Dispose();
            throw;
        }
    }

    public bool Poll() { return Interlocked.Exchange(ref heard, 0) == 1; }

    public void Dispose() {
        if (engine == null) return;
        try { engine.RecognizeAsyncCancel(); }
        catch (InvalidOperationException) {}
        finally { engine.Dispose(); engine = null; }
    }
}
'@

if ($Action -eq 'Check') {
    Write-Output 'JARVIS wake helper compiled; microphone not opened.'
    return
}

if ($Action -eq 'Enable') {
    if (-not (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue)) {
        throw 'Install Node.js 22.12+ before enabling JARVIS Wake.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules\vite\bin\vite.js'))) {
        throw 'Run npm ci in the JARVIS folder before enabling JARVIS Wake.'
    }
    if (-not [JarvisWakeRecognizer]::FindEnglish()) {
        throw 'No Windows desktop English speech recognizer. Install English Speech in Windows Settings.'
    }
    Write-Host 'Allow JARVIS to listen locally for "Wake up, Jarvis" after Windows sign-in?'
    Write-Host 'The tray icon lets you pause or disable it. The HUD requests browser microphone permission separately.'
    if ((Read-Host 'Type YES to enable') -cne 'YES') { return }
    if (Test-Path -LiteralPath $linkPath) {
        $shell = New-Object -ComObject WScript.Shell
        $existing = $shell.CreateShortcut($linkPath)
        if ($existing.Arguments -ne $listenArgs) { throw 'Disable the existing JARVIS Wake setup before moving it to another folder.' }
    } else {
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut($linkPath)
        $shortcut.TargetPath = $psPath
        $shortcut.Arguments = $listenArgs
        $shortcut.WorkingDirectory = $root
        $shortcut.WindowStyle = 7
        $shortcut.Description = 'JARVIS local wake phrase, current user only'
        $shortcut.Save()
    }
    Start-Process -FilePath $psPath -ArgumentList $listenArgs -WorkingDirectory $root -WindowStyle Hidden
    Write-Host 'JARVIS Wake enabled. Look for JARVIS Wake in the notification area.'
    return
}

# Only one listener per user per interactive Windows session.
$created = $false
$stop = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, $eventName, [ref]$created)
if (-not $created) { $stop.Dispose(); return }
$script:recognizer = $null
$script:launcher = $null
$script:status = 'Paused'
$tray = [Windows.Forms.NotifyIcon]::new()
$tray.Icon = [Drawing.SystemIcons]::Information
$menu = [Windows.Forms.ContextMenuStrip]::new()
$caption = $menu.Items.Add('JARVIS Wake')
$caption.Enabled = $false
$pause = $menu.Items.Add('Pause microphone')
$resume = $menu.Items.Add('Resume microphone')
$quit = $menu.Items.Add('Quit until next sign-in')
$disable = $menu.Items.Add('Disable sign-in wake')
$tray.ContextMenuStrip = $menu
$tray.Visible = $true
$timer = [Windows.Forms.Timer]::new()
$timer.Interval = 250

function Wake-Status([string]$message) {
    $script:status = $message
    $tray.Text = 'JARVIS Wake: ' + $message
    $caption.Text = $tray.Text
    $pause.Enabled = $null -ne $script:recognizer
    $resume.Enabled = ($null -eq $script:recognizer) -and
        (($null -eq $script:launcher) -or $script:launcher.HasExited)
}
function Pause-Listening {
    if ($null -ne $script:recognizer) {
        try { $script:recognizer.Dispose() } finally { $script:recognizer = $null }
    }
}
function Resume-Listening {
    if ($null -ne $script:recognizer -or ($null -ne $script:launcher -and -not $script:launcher.HasExited)) { return }
    try {
        $script:recognizer = [JarvisWakeRecognizer]::new()
        Wake-Status 'Listening locally'
    } catch {
        Wake-Status 'Mic or English speech unavailable'
        $tray.ShowBalloonTip(4000, 'JARVIS Wake', $_.Exception.GetBaseException().Message, [Windows.Forms.ToolTipIcon]::Warning)
    }
}
function Open-Hud {
    Pause-Listening
    try {
        $node = (Get-Command node.exe -CommandType Application).Source
        if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules\vite\bin\vite.js'))) { throw 'Run npm ci first.' }
        # Fixed launch arguments only. No transcript, cloud key, or write flag is passed through.
        $env:JARVIS_LOCAL_ONLY = '1'
        $env:PORT = '5173'
        $env:JARVIS_BRIDGE_PORT = '8787'
        $env:JARVIS_BRIDGE_HOST = '127.0.0.1'
        $script:launcher = Start-Process -FilePath $node -ArgumentList 'scripts/start.mjs --local-apps --open --wake-hud' -WorkingDirectory $root -WindowStyle Minimized -PassThru
        Wake-Status 'HUD starting; wake mic muted'
    } catch {
        Wake-Status 'Could not launch HUD'
        $tray.ShowBalloonTip(4000, 'JARVIS Wake', $_.Exception.GetBaseException().Message, [Windows.Forms.ToolTipIcon]::Warning)
    }
}
$pause.add_Click({ Pause-Listening; Wake-Status 'Paused' })
$resume.add_Click({ Resume-Listening })
$quit.add_Click({ [Windows.Forms.Application]::ExitThread() })
$disable.add_Click({
    try {
        if (Test-Path -LiteralPath $linkPath) { Remove-Item -LiteralPath $linkPath }
        [Windows.Forms.Application]::ExitThread()
    } catch { $tray.ShowBalloonTip(4000, 'JARVIS Wake', 'Could not remove startup shortcut.', [Windows.Forms.ToolTipIcon]::Warning) }
})
$timer.add_Tick({
    if ($stop.WaitOne(0)) { [Windows.Forms.Application]::ExitThread(); return }
    if ($null -ne $script:launcher -and $script:launcher.HasExited) {
        $code = $script:launcher.ExitCode
        $script:launcher.Dispose()
        $script:launcher = $null
        if ($code -eq 42) { Resume-Listening }
        elseif ($code -eq 0) { Wake-Status 'Paused; resume when ready' }
        else {
            Wake-Status 'HUD stopped; check ports and setup'
            $tray.ShowBalloonTip(4000, 'JARVIS Wake', 'HUD could not start. Close any other JARVIS instance, then resume from the tray.', [Windows.Forms.ToolTipIcon]::Warning)
        }
    }
    if ($null -ne $script:recognizer) {
        if ($script:recognizer.Fault) { Pause-Listening; Wake-Status 'Mic stopped; resume to retry' }
        elseif ($script:recognizer.Poll()) { Open-Hud }
    }
})
try {
    Resume-Listening
    $timer.Start()
    [Windows.Forms.Application]::Run()
} finally {
    $timer.Dispose()
    Pause-Listening
    $tray.Visible = $false
    $tray.Dispose()
    $menu.Dispose()
    if ($null -ne $script:launcher) { $script:launcher.Dispose() }
    $stop.Dispose()
}
