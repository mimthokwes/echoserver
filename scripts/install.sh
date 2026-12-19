#!/usr/bin/env bash
set -euo pipefail

REPO="${DOCKRA_REPO:-mimthokwes/dockra}"
INSTALL_DIR="/usr/local/bin"
DATA_DIR="${DOCKRA_DATA_DIR:-/DATA}"
PORT="${DOCKRA_PORT:-7000}"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) BIN_NAME="dockrad-linux-amd64" ;;
  aarch64|arm64) BIN_NAME="dockrad-linux-arm64" ;;
  *)
    echo "Unsupported architecture: $ARCH"
    exit 1
    ;;
esac

if [[ $EUID -ne 0 ]]; then
  echo "Please run as root (sudo bash install.sh)"
  exit 1
fi

echo "Installing Dockra ($BIN_NAME)..."
mkdir -p "$DATA_DIR/Stacks" "$DATA_DIR/.dockra"

DOWNLOAD_URL="https://github.com/${REPO}/releases/latest/download/${BIN_NAME}"
curl -fsSL "$DOWNLOAD_URL" -o "${INSTALL_DIR}/dockrad"
chmod +x "${INSTALL_DIR}/dockrad"

cat >/etc/systemd/system/dockrad.service <<EOF
[Unit]
Description=Dockra Home Server & Docker Daemon
After=network-online.target docker.service
Wants=network-online.target docker.service

[Service]
Type=simple
ExecStart=${INSTALL_DIR}/dockrad --port ${PORT} --data-dir ${DATA_DIR}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now dockrad.service

echo "Dockra installed and running on port ${PORT}!"
