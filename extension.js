// FAAAAH! VS Code Extension v1.3.0
const vscode = require('vscode');
const { exec } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

let lastSoundTime = 0;
let previousErrorCount = 0;
let statusBarItem = null;
let isEnabled = true;
let log; // OutputChannel for debugging
let extensionPath; // set on activate, used to locate bundled MP3

const TMP_WAV = path.join(os.tmpdir(), 'faaaah_trombone.wav');
const SAMPLE_RATE = 44100;
const BUNDLED_MP3_NAME = 'FAHHH_Sound_Effect.mp3';

// ── Logging ─────────────────────────────────────────────────────────────────

function logMsg(msg) {
  const ts = new Date().toTimeString().slice(0, 8);
  log.appendLine(`[${ts}] ${msg}`);
}

// ── Play command builder ─────────────────────────────────────────────────────

function buildShellCommand(filePath) {
  const p = os.platform();
  const escaped = filePath.replace(/"/g, '\\"');

  if (p === 'darwin') {
    // afplay on macOS handles MP3, WAV, M4A, AAC natively — always available
    return `afplay "${escaped}"`;
  }

  if (p === 'win32') {
    const winPath = filePath.replace(/\//g, '\\');
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.wav') {
      // SoundPlayer is synchronous and works with WAV
      return `powershell -NoProfile -Command "(New-Object Media.SoundPlayer '${winPath.replace(/'/g, "''")}').PlaySync()"`;
    } else {
      // MP3/other: use wmplayer (always present on Windows)
      return `powershell -NoProfile -Command "& { Add-Type -AssemblyName presentationCore; $mp = New-Object system.windows.media.mediaplayer; $mp.open([uri]'${winPath.replace(/'/g, "''")}'); $mp.play(); Start-Sleep 6; $mp.stop() }"`;
    }
  }

  // Linux: try in order of likelihood
  return (
    `(mpg123 -q "${escaped}" 2>/dev/null) || ` +
    `(ffplay -nodisp -autoexit -loglevel quiet "${escaped}" 2>/dev/null) || ` +
    `(paplay "${escaped}" 2>/dev/null) || ` +
    `(aplay "${escaped}" 2>/dev/null) || ` +
    `(cvlc --play-and-exit "${escaped}" 2>/dev/null)`
  );
}

// ── Core playback ────────────────────────────────────────────────────────────

function playFaaaah(force = false) {
  const now = Date.now();
  const cfg = vscode.workspace.getConfiguration('faaaah');
  const cooldown = cfg.get('cooldownMs', 3500);

  if (!force && now - lastSoundTime < cooldown) {
    logMsg(`Skipped (cooldown: ${cooldown - (now - lastSoundTime)}ms remaining)`);
    return;
  }
  lastSoundTime = now;

  const customPath = cfg.get('customSoundPath', '').trim();
  let filePath;

  if (customPath) {
    if (!fs.existsSync(customPath)) {
      logMsg(`ERROR: Custom sound file not found: "${customPath}"`);
      vscode.window.showErrorMessage(
        `FAAAAH: File not found: "${customPath}"`,
        'Choose File…'
      ).then(s => { if (s === 'Choose File…') vscode.commands.executeCommand('faaaah.browse'); });
      return;
    }
    filePath = customPath;
    logMsg(`Playing custom file: ${filePath}`);
  } else {
    // Try the bundled MP3 first (ships inside the extension)
    const bundledMp3 = path.join(extensionPath, BUNDLED_MP3_NAME);
    if (fs.existsSync(bundledMp3)) {
      filePath = bundledMp3;
      logMsg(`Playing bundled MP3: ${filePath}`);
    } else {
      // Fallback: synthesize the sad trombone WAV
      if (!fs.existsSync(TMP_WAV)) {
        logMsg('Bundled MP3 not found, falling back to synthesized WAV...');
        if (!generateWavFile()) {
          logMsg('ERROR: Failed to generate fallback WAV');
          return;
        }
      }
      filePath = TMP_WAV;
      logMsg(`Playing fallback trombone WAV: ${filePath}`);
    }
  }

  const cmd = buildShellCommand(filePath);
  logMsg(`Running: ${cmd}`);

  exec(cmd, { timeout: 10000 }, (err, stdout, stderr) => {
    if (err) {
      logMsg(`Playback error (code ${err.code}): ${err.message}`);
      if (stderr) logMsg(`stderr: ${stderr.trim()}`);
      // Show the output channel so user can see what's wrong
      vscode.window.showWarningMessage(
        'FAAAAH: Sound playback failed — run "FAAAAH: Diagnose" for details.',
        'Diagnose'
      ).then(s => { if (s === 'Diagnose') vscode.commands.executeCommand('faaaah.diagnose'); });
    } else {
      logMsg('Playback finished OK');
    }
  });
}

// ── Diagnose command ─────────────────────────────────────────────────────────

async function diagnose() {
  log.show(true);
  logMsg('=== FAAAAH DIAGNOSE ===');
  logMsg(`Platform: ${os.platform()} ${os.arch()}`);
  logMsg(`Node: ${process.version}`);

  const cfg = vscode.workspace.getConfiguration('faaaah');
  const customPath = cfg.get('customSoundPath', '').trim();
  logMsg(`Custom sound path: "${customPath}"`);
  if (customPath) {
    logMsg(`Custom file exists: ${fs.existsSync(customPath)}`);
  }
  logMsg(`Built-in WAV exists: ${fs.existsSync(TMP_WAV)}`);
  logMsg(`Enabled: ${isEnabled}`);

  const p = os.platform();

  if (p === 'darwin') {
    exec('which afplay', (e, out) => logMsg(`afplay: ${e ? 'NOT FOUND' : out.trim()}`));
  } else if (p === 'win32') {
    logMsg('Windows: using PowerShell Media.SoundPlayer (WAV) or MediaPlayer (MP3)');
    exec('powershell -NoProfile -Command "echo ok"', (e, out) =>
      logMsg(`PowerShell: ${e ? 'ERROR: ' + e.message : out.trim()}`));
  } else {
    const players = ['mpg123', 'ffplay', 'paplay', 'aplay', 'cvlc'];
    for (const pl of players) {
      exec(`which ${pl}`, (e, out) => logMsg(`${pl}: ${e ? 'not found' : out.trim()}`));
    }
  }

  // Try actually playing and report result
  logMsg('Attempting test playback now...');
  const testFile = customPath && fs.existsSync(customPath) ? customPath : TMP_WAV;
  if (!fs.existsSync(testFile)) generateWavFile();

  const cmd = buildShellCommand(testFile);
  logMsg(`Command: ${cmd}`);

  exec(cmd, { timeout: 10000 }, (err, stdout, stderr) => {
    if (err) {
      logMsg(`FAILED: ${err.message}`);
      if (stderr) logMsg(`stderr: ${stderr}`);
      vscode.window.showErrorMessage(
        `FAAAAH can't play audio. Check the FAAAAH output log for details.`,
        'Open Log'
      ).then(s => { if (s === 'Open Log') log.show(); });
    } else {
      logMsg('SUCCESS: Audio played!');
      vscode.window.showInformationMessage('✅ FAAAAH audio is working!');
    }
    logMsg('=== END DIAGNOSE ===');
  });
}

// ── WAV synthesis ────────────────────────────────────────────────────────────

function synthesizeSadTrombone(volume = 0.8) {
  const notes = [
    { freq: 466.2, start: 0.00, dur: 0.45, slide: false },
    { freq: 392.0, start: 0.45, dur: 0.45, slide: false },
    { freq: 311.1, start: 0.90, dur: 0.45, slide: false },
    { freq: 277.2, start: 1.35, dur: 1.80, slide: true  },
  ];
  const totalSamples = Math.floor(SAMPLE_RATE * 3.2);
  const output = new Float32Array(totalSamples);

  for (const note of notes) {
    const startSample = Math.floor(note.start * SAMPLE_RATE);
    const numSamples = Math.floor(note.dur * SAMPLE_RATE);
    const endFreq = note.slide ? 103.8 : note.freq;
    let phase = 0, vibPhase = 0, bp = 0, lp = 0;

    for (let i = 0; i < numSamples; i++) {
      const t = i / SAMPLE_RATE;
      const tNorm = t / note.dur;
      const baseFreq = note.slide
        ? note.freq * Math.pow(endFreq / note.freq, Math.pow(tNorm, 1.4))
        : note.freq;
      const vibDepth = note.slide ? 4.0 * Math.min(1, tNorm * 3) : 3.0 * Math.min(1, tNorm * 6);
      const freq = Math.max(30, baseFreq + vibDepth * Math.sin(2 * Math.PI * vibPhase));
      vibPhase += 5.8 / SAMPLE_RATE;
      phase += freq / SAMPLE_RATE;
      if (phase >= 1) phase -= 1;

      let osc = 0;
      for (const [h, a] of [[1,1],[2,0.6],[3,0.7],[4,0.3],[5,0.4],[6,0.15],[7,0.2],[8,0.08]]) {
        osc += ((phase * h % 1) * 2 - 1) * a;
      }
      osc /= 3.5;

      let amp;
      if (note.slide) {
        const attack = Math.min(1, tNorm / 0.04);
        const decay = tNorm < 0.15 ? 1.0 : Math.pow(1 - (tNorm - 0.15) / 0.85, 0.8);
        amp = attack * decay;
      } else {
        const attack = Math.min(1, tNorm / 0.03);
        const decay = tNorm > 0.2 ? Math.pow(1 - (tNorm - 0.2) / 0.80, 1.2) : 1.0;
        amp = attack * decay;
      }

      const wahOpen  = note.slide ? 1200 : 1400;
      const wahClose = note.slide ? 180  : 250;
      const cutoff = wahOpen * Math.pow(wahClose / wahOpen, Math.pow(tNorm, note.slide ? 0.6 : 0.8));
      const f = 2 * Math.sin(Math.PI * Math.min(cutoff, SAMPLE_RATE * 0.45) / SAMPLE_RATE);
      const hp = osc - lp - 0.18 * bp;
      bp += f * hp; lp += f * bp;

      const idx = startSample + i;
      if (idx < totalSamples) output[idx] += (bp * 0.65 + osc * 0.35) * amp;
    }
  }

  let peak = 0;
  for (const s of output) if (Math.abs(s) > peak) peak = Math.abs(s);
  if (peak > 0) {
    const g = (volume * 0.92) / peak;
    for (let i = 0; i < output.length; i++) output[i] *= g;
  }
  return output;
}

function samplesToWav(samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28); buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  return buf;
}

function generateWavFile() {
  try {
    const cfg = vscode.workspace.getConfiguration('faaaah');
    fs.writeFileSync(TMP_WAV, samplesToWav(synthesizeSadTrombone(cfg.get('volume', 0.8))));
    logMsg(`Built-in WAV written to: ${TMP_WAV}`);
    return true;
  } catch (e) {
    logMsg(`WAV generation error: ${e.message}`);
    return false;
  }
}

// ── Extension lifecycle ──────────────────────────────────────────────────────

function activate(context) {
  log = vscode.window.createOutputChannel('FAAAAH');
  context.subscriptions.push(log);
  extensionPath = context.extensionPath; // path to the installed extension folder
  logMsg('Extension activated');
  logMsg(`Extension path: ${extensionPath}`);

  isEnabled = vscode.workspace.getConfiguration('faaaah').get('enabled', true);

  // Status bar
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'faaaah.toggle';
  updateStatusBar();
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('faaaah.test', () => {
      log.show(true);
      playFaaaah(true);
    }),

    vscode.commands.registerCommand('faaaah.toggle', () => {
      isEnabled = !isEnabled;
      vscode.workspace.getConfiguration('faaaah').update('enabled', isEnabled, vscode.ConfigurationTarget.Global);
      updateStatusBar();
      logMsg(`Toggled: ${isEnabled ? 'ON' : 'OFF'}`);
      vscode.window.showInformationMessage(isEnabled ? '🔊 FAAAAH ON' : '🔇 FAAAAH OFF');
    }),

    vscode.commands.registerCommand('faaaah.browse', async () => {
      const uris = await vscode.window.showOpenDialog({
        title: 'Choose your FAAAAH sound file',
        filters: { 'Audio Files': ['mp3', 'wav', 'ogg', 'm4a', 'aac'] },
        canSelectMany: false,
      });
      if (!uris?.length) return;
      const filePath = uris[0].fsPath;
      await vscode.workspace.getConfiguration('faaaah')
        .update('customSoundPath', filePath, vscode.ConfigurationTarget.Global);
      logMsg(`Custom sound set to: ${filePath}`);
      updateStatusBar();
      const sel = await vscode.window.showInformationMessage(
        `🎵 Custom sound: ${path.basename(filePath)}`, 'Test It!'
      );
      if (sel === 'Test It!') playFaaaah(true);
    }),

    vscode.commands.registerCommand('faaaah.diagnose', diagnose)
  );

  // Error trigger
  context.subscriptions.push(
    vscode.languages.onDidChangeDiagnostics((event) => {
      if (!isEnabled || !vscode.workspace.getConfiguration('faaaah').get('triggerOnErrors', true)) return;
      let totalErrors = 0;
      for (const uri of event.uris) {
        totalErrors += vscode.languages.getDiagnostics(uri)
          .filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
      }
      logMsg(`Diagnostics changed: ${totalErrors} errors (was ${previousErrorCount})`);
      if (totalErrors > previousErrorCount) playFaaaah();
      previousErrorCount = totalErrors;
    })
  );

  // Test failure trigger
  try { patchTestControllers(context); } catch (e) { logMsg(`Test patch error: ${e.message}`); }

  // Config watcher
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('faaaah.enabled')) {
        isEnabled = vscode.workspace.getConfiguration('faaaah').get('enabled', true);
        updateStatusBar();
      }
      if (e.affectsConfiguration('faaaah.customSoundPath')) updateStatusBar();
      if (e.affectsConfiguration('faaaah.volume')) {
        try { fs.unlinkSync(TMP_WAV); } catch (_) {}
        generateWavFile();
      }
    })
  );

  generateWavFile();

  vscode.window.showInformationMessage('🎺 FAAAAH! ready.', 'Test Sound', 'Choose Sound File…', 'Diagnose')
    .then(sel => {
      if (sel === 'Test Sound') { log.show(true); playFaaaah(true); }
      if (sel === 'Choose Sound File…') vscode.commands.executeCommand('faaaah.browse');
      if (sel === 'Diagnose') vscode.commands.executeCommand('faaaah.diagnose');
    });
}

function updateStatusBar() {
  if (!statusBarItem) return;
  const custom = vscode.workspace.getConfiguration('faaaah').get('customSoundPath', '').trim();
  statusBarItem.text = isEnabled ? (custom ? '🎵 FAAAAH' : '🎺 FAAAAH') : '🔇 FAAAAH';
  statusBarItem.tooltip = isEnabled
    ? (custom ? `Custom: ${path.basename(custom)} (click to mute)` : 'Built-in trombone (click to mute)')
    : 'FAAAAH muted (click to unmute)';
}

function patchTestControllers(context) {
  if (!vscode.tests?.createTestController) return;
  const orig = vscode.tests.createTestController.bind(vscode.tests);
  vscode.tests.createTestController = function (id, label) {
    const ctrl = orig(id, label);
    if (ctrl?.createTestRun) {
      const origRun = ctrl.createTestRun.bind(ctrl);
      ctrl.createTestRun = function (req, name, persist) {
        const run = origRun(req, name, persist);
        if (run?.failed) {
          const origFailed = run.failed.bind(run);
          run.failed = function (test, msg, dur) {
            if (isEnabled && vscode.workspace.getConfiguration('faaaah').get('triggerOnTestFailures', true)) {
              logMsg('Test failed — playing FAAAAH');
              playFaaaah();
            }
            return origFailed(test, msg, dur);
          };
        }
        return run;
      };
    }
    return ctrl;
  };
  context.subscriptions.push(new vscode.Disposable(() => {
    try { vscode.tests.createTestController = orig; } catch (_) {}
  }));
}

function deactivate() {
  try { fs.unlinkSync(TMP_WAV); } catch (_) {}
}

module.exports = { activate, deactivate };
