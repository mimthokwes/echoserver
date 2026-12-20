<div align="center">
  <img src="web/public/logo.svg" alt="EchoServer Logo" width="84" height="84" />
  <h1>EchoServer</h1>
  <p><strong>Lightweight Self-Hosted Home Server &amp; Docker Dashboard</strong></p>
  <p>Built with <strong>Rust</strong> (single static binary) + <strong>React &amp; Tailwind CSS</strong> — crafted for ARM64 STB (Armbian) and x86_64 servers.</p>
</div>

---

## Features

- **Single Static Binary (`echoserverd`)**: Frontend static assets are embedded directly into the Rust binary via `rust-embed` — zero Node.js runtime or reverse proxy required on the server.
- **ARM64 STB &amp; x86_64 Ready**: Cross-compiled to `aarch64-unknown-linux-musl` and `x86_64-unknown-linux-musl` with bundled SQLite (`rusqlite`) and zero external shared library dependencies.
- **Docker &amp; Compose Management**: Deploy stacks via Quick Form or raw `docker-compose.yml`, start/stop/restart/update/uninstall apps, stream container logs, and open interactive container shells.
- **System Telemetry**: Live WebSocket stream for CPU %, SoC thermal sensor (`/sys/class/thermal`), RAM, Network I/O, Root Storage health, and host power controls.
- **Fullscreen Files Manager**: Browse `/DATA`, `Stacks`, `Downloads`, `Media`, and mounted USB drives; upload files/folders, preview images, and edit text/config files in-browser.
- **Single-Admin Security**: First-time setup admin account with Argon2id password hashing and HttpOnly JWT session cookies, plus customizable dashboard wallpaper.

---

## Quick Install (ARM64 STB / x86_64 Linux)

Run on your server (requires `root` and Docker installed):

```bash
curl -fsSL https://raw.githubusercontent.com/mimthokwes/echoserver/main/scripts/install.sh | sudo bash
```

Once installed, open **`http://<SERVER-IP>:7000`** in your browser to create your admin account.

### Manual Run

```bash
echoserverd --port 7000 --data-dir /DATA
```

---

## Local Development

Requirements: **Rust** (with `cargo`), **Node.js 20+**, and **Docker**.

```bash
# Terminal 1: Start Rust daemon on :7000
cargo run -p echoserverd -- --data-dir ./data

# Terminal 2: Start Vite frontend dev server on :5000 (proxies /api and /ws to :7000)
npm --prefix web run dev
```

Open **`http://localhost:5000`** for hot-reload development, or **`http://localhost:7000`** to test the embedded build.

---

## Tech Stack

- **Daemon**: Rust, `axum`, `tokio`, `bollard` (Docker Engine API), `sysinfo`, `rusqlite` (bundled), `argon2`, `rust-embed`
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `@xterm/xterm`, `lucide-react`

---

## License

MIT
