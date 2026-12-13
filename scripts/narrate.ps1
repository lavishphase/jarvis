param([Parameter(Mandatory=$true)][ValidatePattern('^[a-zA-Z]{2}-[a-zA-Z]{2}$')][string]$Locale)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voice = $speech.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq $Locale } | Select-Object -First 1
    if (-not $voice) { throw 'Install a matching Windows desktop voice.' }
    $speech.SelectVoice($voice.VoiceInfo.Name)
    $speech.SetOutputToWaveFile((Join-Path $PWD 'voice.wav'))
    $speech.Speak((Get-Content -LiteralPath 'narration.txt' -Raw -Encoding UTF8))
} finally { $speech.Dispose() }
