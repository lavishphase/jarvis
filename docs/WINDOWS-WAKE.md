# “Wake up, Jarvis” on Windows

This optional current-user launcher listens for one fixed English phrase after
you sign in to an awake Windows desktop. The wake audio is handled by Windows'
desktop recognizer, not sent to JARVIS, an AI model, or a server. No audio files
or transcripts are kept by the listener. The phrase opens the blue HUD; trailing
words cannot execute a command from the listener.

1. In the JARVIS checkout, use Node.js 22.12+ with npm. The enable script
   runs `npm ci` if Vite is missing. Make sure Windows has a desktop English speech recognizer installed
   and your default microphone works for desktop apps. Microsoft Edge or
   Chrome as your default browser is recommended.
2. Run `Enable-JARVIS-Wake.cmd` and type `YES`. Find **JARVIS Wake** in the
   notification area (sometimes inside the overflow arrow).
3. Say **Wake up, Jarvis**. The launcher releases the native wake microphone
   and starts one local HUD. The browser may ask for its own microphone
   permission on first use. Wait for the HUD to show it is listening before
   speaking a second request; “Aaj ka kya update hai?” reads today's local
   Personal Desk, laptop readings and latest Studio export. Use the regular Offline launcher
   for other Personal Desk actions.

The launcher starts without paid model keys or general desktop write access.
Explicit [Studio](STUDIO.md) commands can create local drafts and media in JARVIS-Studio. General chat needs
an installed local Ollama model with Ollama cloud features disabled. Browser
dictation is separate: even without JARVIS cloud keys, your browser may use a
network speech service, and it may block spoken replies until you interact
with the page. The *wake phrase* does not use browser dictation. This does not
wake a sleeping or powered-off computer, run before sign-in, or bypass Windows
or browser permissions.

**Pause microphone** stops native recognition. **Quit until next sign-in**
closes the tray listener without removing startup. To remove startup and stop
the listener, choose **Disable sign-in wake** or run `Disable-JARVIS-Wake.cmd`.
These controls do not close an already-open HUD or control the browser's own
microphone; close that tab to stop its voice loop. No second HUD is opened
while the wake-launched server runs. After the HUD connects, close its tab or say
**Jarvis, go to sleep** while listening. If the browser refuses to close the
tab, a static resting page replaces the HUD. Eight seconds after the last connected
HUD disconnects, the launcher stops both servers and resumes local wake recognition.
Refreshing within that window keeps the session alive. If the HUD never connected,
stop its minimized terminal with Ctrl+C and choose **Resume microphone** in the tray.
Close other JARVIS instances before waking
to avoid ports 5173/8787 being occupied.

## Real Windows acceptance check

Sign out and in after enabling. Disconnect Wi-Fi, say the phrase, and verify
that one HUD opens and repeated phrases do not open extra windows. Verify the
tray pause and disable options, resuming after a microphone disconnect, and
sleep/resume. Reconnect if browser dictation needs the network and test spoken
commands separately. A Windows syntax/compile check does not exercise these
microphone, browser, or sign-in interactions.
