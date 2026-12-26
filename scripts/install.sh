#!/usr/bin/env bash
set -euo pipefail

REPO="${ECHOSERVER_REPO:-mimthokwes/echoserver}"
INSTALL_DIR="/usr/local/bin"
DATA_DIR="${ECHOSERVER_DATA_DIR:-/DATA}"
STATE_DIR="${ECHOSERVER_STATE_DIR:-/var/lib/echoserver}"
CACHE_DIR="${ECHOSERVER_CACHE_DIR:-/var/cache/echoserver}"
PORT="${ECHOSERVER_PORT:-7000}"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) BIN_NAME="echoserverd-linux-amd64" ;;
  aarch64|arm64) BIN_NAME="echoserverd-linux-arm64" ;;
  *)
    echo "Unsupported architecture: $ARCH"
    exit 1
    ;;
esac

if [[ $EUID -ne 0 ]]; then
  echo "Please run as root (sudo bash install.sh)"
  exit 1
fi

echo "Installing EchoServer ($BIN_NAME)..."
mkdir -p "$DATA_DIR/Stacks" "$STATE_DIR" "$CACHE_DIR"

DOWNLOAD_URL="https://github.com/${REPO}/releases/latest/download/${BIN_NAME}"
curl -fsSL "$DOWNLOAD_URL" -o "${INSTALL_DIR}/echoserverd"
chmod +x "${INSTALL_DIR}/echoserverd"

cat >/etc/systemd/system/echoserverd.service <<EOF
[Unit]
Description=EchoServer Home Server & Docker Daemon
After=network-online.target docker.service
Wants=network-online.target docker.service

[Service]
Type=simple
ExecStart=${INSTALL_DIR}/echoserverd --port ${PORT} --data-dir ${DATA_DIR} --state-dir ${STATE_DIR} --cache-dir ${CACHE_DIR}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now echoserverd.service

echo "EchoServer installed and running on port ${PORT}!"
