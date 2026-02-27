# 💀 FAAAAH! — Error Sound Effects for VS Code

> Plays a sound effect every time your code breaks.

![VS Code](https://img.shields.io/badge/VS%20Code-Extension-blue?logo=visualstudiocode)
![Version](https://img.shields.io/badge/version-1.3.0-red)
![License](https://img.shields.io/badge/license-MIT-green)

---

## 🔊 Demo

Every time you introduce a code error, you'll hear it. Loud and clear.

---

## ✨ Features

- 🎵 **Bundled sound** — works out of the box, no setup needed
- 🎤 **Custom sound support** — use any MP3 or WAV file you want
- 🌐 **All languages** — hooks into VS Code's diagnostic system (JS, TS, Python, Rust, Go, Java, C++, and every other language)
- ❌ **Test failure detection** — works with Jest, Pytest, Cargo test, Go test, and any framework using the VS Code Testing API
- ⚡ **Cooldown** — won't spam you if 50 errors appear at once
- 🔇 **Status bar toggle** — mute/unmute with one click
- 🔍 **Diagnose command** — built-in debugger if audio isn't working

---

## 📦 Installation

### Option A — Install from VSIX (easiest)

1. Download the latest `.vsix` from [Releases](../../releases)
2. Open VS Code
3. Press `Ctrl+Shift+P` → **Extensions: Install from VSIX...**
4. Select the downloaded file
5. Write some broken code 💀

### Option B — Build from source

```bash
git clone https://github.com/EDProgrammerist/faaaah.git
cd faaaah
npm install -g @vscode/vsce
vsce package
# installs faaaah-1.3.0.vsix
```

---

## 🎛️ Settings

Go to `Ctrl+,` and search **faaaah**:

| Setting | Default | Description |
|---|---|---|
| `faaaah.enabled` | `true` | Enable/disable sounds |
| `faaaah.customSoundPath` | `""` | Path to your own MP3/WAV file |
| `faaaah.volume` | `0.8` | Volume for built-in sound (0.0–1.0) |
| `faaaah.triggerOnErrors` | `true` | Play on code errors |
| `faaaah.triggerOnTestFailures` | `true` | Play on test failures |
| `faaaah.cooldownMs` | `3500` | Min ms between sounds |

---

## 🎮 Commands

Press `Ctrl+Shift+P` and search **FAAAAH**:

| Command | Description |
|---|---|
| `FAAAAH: Test the Sound` | Hear it right now |
| `FAAAAH: Toggle Sound On/Off` | Quick mute/unmute |
| `FAAAAH: Choose Custom Sound File...` | Pick your own MP3/WAV |
| `FAAAAH: Diagnose (why no sound?)` | Debug audio issues |

---

## 🖥️ Platform Support

| Platform | Audio Player Used |
|---|---|
| macOS | `afplay` (built-in, always works) |
| Windows | PowerShell `Media.SoundPlayer` / `MediaPlayer` |
| Linux | `mpg123`, `ffplay`, `paplay`, or `aplay` |

**Linux users:** if no sound, install `mpg123`:
```bash
sudo apt install mpg123        # Debian/Ubuntu
sudo dnf install mpg123        # Fedora
sudo pacman -S mpg123          # Arch
```

---

## 🛠️ Development

```bash
git clone https://github.com/EDProgrammerist/faaaah.git
cd faaaah

# Open in VS Code
code .

# Press F5 to launch Extension Development Host
# Make an error in any file to trigger the sound
```

---

## 📄 License

MIT — do whatever you want with it.

---

*Made with 💀.*
