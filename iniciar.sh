#!/usr/bin/env bash
# Enciende Stop si está apagado y abre la pantalla del host.
cd "$(dirname "$(readlink -f "$0")")" || exit 1

# Sin systemd (Mac y algunos Linux) el servidor queda en esta ventana.
if ! command -v systemd-run >/dev/null || ! systemctl --user show-environment >/dev/null 2>&1; then
  exec node servidor.js --abrir
fi

# Ajustes propios de este PC, si los hay.
[ -f red.local.sh ] && . ./red.local.sh
STOP_PUERTO=${STOP_PUERTO:-2413}

if ! systemctl --user is-active --quiet stop-en-vivo; then
  systemctl --user reset-failed stop-en-vivo 2>/dev/null
  systemd-run --user --quiet --unit=stop-en-vivo --property=Restart=on-failure --setenv=STOP_PUERTO="$STOP_PUERTO" ${STOP_URL:+--setenv=STOP_URL="$STOP_URL"} --working-directory="$PWD" "$(command -v node)" servidor.js
  for _ in {1..40}; do
    curl -fs -o /dev/null "http://localhost:$STOP_PUERTO/" && break
    sleep 0.1
  done
fi
[ "$1" = "--sin-abrir" ] || xdg-open "http://localhost:$STOP_PUERTO/host"
