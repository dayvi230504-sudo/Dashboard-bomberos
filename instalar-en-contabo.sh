#!/bin/bash

# Script de instalación automática para Contabo
# Ejecutar en el servidor: bash instalar-en-contabo.sh

set -e  # Salir si hay errores

echo "========================================"
echo "  SYREIAX GLOBAL - Instalación Contabo"
echo "========================================"
echo ""

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Verificar que estamos en el directorio correcto
if [ ! -f "app.py" ]; then
    echo -e "${RED}Error: No se encuentra app.py${NC}"
    echo "Asegúrate de estar en el directorio Dashboard"
    exit 1
fi

echo -e "${YELLOW}1. Actualizando sistema...${NC}"
sudo apt update -qq

echo -e "${YELLOW}2. Instalando dependencias del sistema...${NC}"
sudo apt install -y python3 python3-pip python3-venv nginx certbot python3-certbot-nginx

echo -e "${YELLOW}3. Creando entorno virtual de Python...${NC}"
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate

echo -e "${YELLOW}4. Instalando dependencias de Python...${NC}"
pip install --upgrade pip -q
pip install -r requirements.txt -q

echo -e "${YELLOW}5. Configurando permisos...${NC}"
sudo chown -R www-data:www-data /var/www/Dashboard
sudo chmod -R 755 /var/www/Dashboard

echo -e "${YELLOW}6. Creando servicio systemd...${NC}"
sudo tee /etc/systemd/system/syreiax.service > /dev/null <<EOF
[Unit]
Description=SYREIAX Global Backend
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/Dashboard
Environment="PATH=/var/www/Dashboard/venv/bin"
Environment="FLASK_DEBUG=false"
ExecStart=/var/www/Dashboard/venv/bin/python /var/www/Dashboard/app.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

echo -e "${YELLOW}7. Activando servicio...${NC}"
sudo systemctl daemon-reload
sudo systemctl enable syreiax
sudo systemctl start syreiax

echo -e "${YELLOW}8. Verificando que el servicio está corriendo...${NC}"
sleep 2
if sudo systemctl is-active --quiet syreiax; then
    echo -e "${GREEN}✓ Servicio activo${NC}"
else
    echo -e "${RED}✗ Error: El servicio no está corriendo${NC}"
    echo "Revisa los logs con: sudo journalctl -u syreiax -n 50"
    exit 1
fi

echo -e "${YELLOW}9. Configurando Nginx...${NC}"

# Pedir dominio
read -p "Ingresa tu dominio (ej: mi-servidor.com): " DOMAIN

if [ -z "$DOMAIN" ]; then
    echo -e "${RED}Error: Debes ingresar un dominio${NC}"
    exit 1
fi

sudo tee /etc/nginx/sites-available/syreiax > /dev/null <<EOF
server {
    listen 80;
    server_name ${DOMAIN} www.${DOMAIN};

    # Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        
        # CORS
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type, Authorization' always;
        
        if (\$request_method = 'OPTIONS') {
            return 204;
        }
    }

    # Frontend React App
    location /app/ {
        alias /var/www/Dashboard/app-movil/dist/;
        try_files \$uri \$uri/ /app/index.html;
        index index.html;
    }

    # Dashboard HTML
    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    }
}
EOF

# Activar sitio
sudo ln -sf /etc/nginx/sites-available/syreiax /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

echo -e "${YELLOW}10. Verificando configuración de Nginx...${NC}"
if sudo nginx -t; then
    echo -e "${GREEN}✓ Configuración válida${NC}"
    sudo systemctl restart nginx
else
    echo -e "${RED}✗ Error en la configuración de Nginx${NC}"
    exit 1
fi

echo ""
echo -e "${YELLOW}11. Configurando SSL (HTTPS)...${NC}"
echo "Esto es OBLIGATORIO para que funcione en móviles"
read -p "¿Configurar HTTPS ahora? (s/n): " CONFIGURE_SSL

if [[ "$CONFIGURE_SSL" =~ ^[Ss]$ ]]; then
    echo "Configurando certificado SSL..."
    sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN} --non-interactive --agree-tos --email admin@${DOMAIN} || {
        echo -e "${YELLOW}No se pudo configurar SSL automáticamente${NC}"
        echo "Ejecuta manualmente: sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
    }
else
    echo -e "${YELLOW}SSL no configurado. Ejecuta después:${NC}"
    echo "sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
fi

echo ""
echo "========================================"
echo -e "${GREEN}  ¡Instalación completada!${NC}"
echo "========================================"
echo ""
echo "URLs disponibles:"
echo "  - Dashboard: http://${DOMAIN}/"
echo "  - App Móvil: http://${DOMAIN}/app/"
echo "  - API: http://${DOMAIN}/api/reportes"
echo ""
echo "Comandos útiles:"
echo "  - Ver logs: sudo journalctl -u syreiax -f"
echo "  - Reiniciar: sudo systemctl restart syreiax"
echo "  - Estado: sudo systemctl status syreiax"
echo ""
echo -e "${YELLOW}IMPORTANTE:${NC} Configura HTTPS para que funcione en móviles"
echo ""




