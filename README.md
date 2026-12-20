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

## Installation

### Quick Install (ARM64 STB / x86_64 Linux)

Run on your server (requires `root` and Docker installed):

```bash
curl -fsSL https://raw.githubusercontent.com/mimthokwes/echoserver/main/scripts/install.sh | sudo bash
```

Once installed, open **`http://<SERVER-IP>:7000`** in your browser to create your admin account.

### Manual Run

```bash
echoserverd --port 7000 --data-dir /DATA
```

### Local Development

Requirements: **Rust** (`cargo`), **Node.js 20+**, and **Docker**.

```bash
# Terminal 1: Start Rust daemon on :7000
cargo run -p echoserverd -- --data-dir ./data

# Terminal 2: Start Vite frontend dev server on :5000 (proxies /api and /ws to :7000)
npm --prefix web run dev
```

Open **`http://localhost:5000`** for hot-reload development, or **`http://localhost:7000`** to test the embedded build.

---

## Performance

Release build (`echoserverd v0.1.3`) footprint and HTTP benchmark on a low-power dual-core x86_64 host (idle state, no active containers):

| Metric | Result | Notes |
| :--- | :--- | :--- |
| **Release Binary Size** | **14.18 MB** (`11.02 MB` stripped) | Single static binary with embedded UI (`968 KB`) & bundled SQLite |
| **Startup Time** | **~514 ms** | Ready to serve `/api/health` (`200 OK`) |
| **Idle RAM (`VmRSS`)** | **12.77 MB** (6 threads) | Single-process modular monolith, zero GC overhead |
| **Post-Load RAM (`VmRSS`)** | **13.84 MB** | After 800 concurrent HTTP requests |
| **API Throughput (`/api/health`)** | **~608 req/s** | 10 concurrent workers (no keep-alive): `8.03 ms` p50, `17.34 ms` p95 |
| **Static UI Throughput (`/`)** | **~1,113 req/s** | 10 concurrent workers (no keep-alive): `7.57 ms` p50, `16.34 ms` p95 |

---

## Tech Stack

- **Daemon**: Rust, `axum`, `tokio`, `bollard` (Docker Engine API), `sysinfo`, `rusqlite` (bundled), `argon2`, `rust-embed`
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `@xterm/xterm`, `lucide-react`

---

## License

MIT
