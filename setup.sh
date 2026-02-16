#!/bin/bash
# Familienküche - Setup Script für Raspberry Pi
#
# Verwendung:
#   chmod +x setup.sh
#   ./setup.sh

set -e

echo "=== Familienküche Setup ==="
echo ""

# Verzeichnis prüfen
INSTALL_DIR="/opt/familienkueche"

if [ "$EUID" -ne 0 ]; then
    echo "Bitte als root ausführen: sudo ./setup.sh"
    exit 1
fi

# Benutzer ermitteln (wer sudo aufgerufen hat)
APP_USER="${SUDO_USER:-pi}"
echo "Installiere für Benutzer: $APP_USER"

# 1. Verzeichnis erstellen
echo "[1/6] Erstelle Verzeichnis..."
mkdir -p "$INSTALL_DIR"

# 2. Dateien kopieren
echo "[2/6] Kopiere Dateien..."
cp -r app "$INSTALL_DIR/"
cp -r data "$INSTALL_DIR/"
cp requirements.txt "$INSTALL_DIR/"
cp familienkueche.service "$INSTALL_DIR/"

# Berechtigungen setzen
chown -R "$APP_USER:$APP_USER" "$INSTALL_DIR"

# 3. Virtual Environment
echo "[3/6] Erstelle Virtual Environment..."
cd "$INSTALL_DIR"
sudo -u "$APP_USER" python3 -m venv venv

# 4. Dependencies installieren
echo "[4/6] Installiere Dependencies..."
sudo -u "$APP_USER" "$INSTALL_DIR/venv/bin/pip" install --upgrade pip
sudo -u "$APP_USER" "$INSTALL_DIR/venv/bin/pip" install -r requirements.txt

# 5. .env Datei
echo "[5/6] Konfiguration..."
if [ ! -f "$INSTALL_DIR/.env" ]; then
    echo "ANTHROPIC_API_KEY=sk-ant-DEIN-API-KEY-HIER" > "$INSTALL_DIR/.env"
    chown pi:pi "$INSTALL_DIR/.env"
    chmod 600 "$INSTALL_DIR/.env"
    echo ""
    echo "WICHTIG: Bitte bearbeite $INSTALL_DIR/.env und trage deinen API-Key ein!"
    echo ""
fi

# 6. systemd Service
echo "[6/6] Installiere systemd Service..."
cp "$INSTALL_DIR/familienkueche.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable familienkueche

echo ""
echo "=== Setup abgeschlossen ==="
echo ""
echo "Nächste Schritte:"
echo "  1. API-Key eintragen: sudo nano /opt/familienkueche/.env"
echo "  2. Service starten:   sudo systemctl start familienkueche"
echo "  3. Status prüfen:     sudo systemctl status familienkueche"
echo "  4. App öffnen:        http://$(hostname -I | awk '{print $1}'):8080"
echo ""
