# 🚀 Desplegar SYREIAX GLOBAL en Contabo

Esta guía te ayudará a desplegar tanto el backend (Flask) como el frontend (React) en tu servidor Contabo.

---

## 📋 Requisitos Previos

- Servidor Contabo con acceso SSH
- Python 3.8+ instalado
- Node.js 18+ instalado
- Dominio configurado (opcional pero recomendado)
- Certificado SSL (Let's Encrypt es gratis)

---

## 🔧 Parte 1: Preparar el Backend (Flask)

### Paso 1: Conectarse al servidor

```bash
ssh usuario@tu-servidor-contabo.com
```

### Paso 2: Instalar dependencias del sistema

```bash
sudo apt update
sudo apt install -y python3 python3-pip python3-venv nginx certbot python3-certbot-nginx
```

### Paso 3: Clonar o subir el código

**Opción A: Si tienes Git en el servidor:**
```bash
cd /var/www
git clone tu-repositorio
cd Dashboard
```

**Opción B: Subir archivos manualmente:**
```bash
# En tu computadora local, comprime el proyecto
# Luego sube los archivos por SFTP o SCP
scp -r Dashboard usuario@tu-servidor:/var/www/
```

### Paso 4: Configurar entorno virtual

```bash
cd /var/www/Dashboard
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
# Si no tienes requirements.txt, instala manualmente:
pip install flask flask-cors
```

### Paso 5: Configurar variables de entorno

```bash
nano .env
```

Agrega:
```
FLASK_ENV=production
FLASK_DEBUG=False
DATABASE_PATH=/var/www/Dashboard/reportes.db
SERIAL_ENABLED=false
MAX_REPORTES=1000
```

### Paso 6: Crear servicio systemd

```bash
sudo nano /etc/systemd/system/syreiax-backend.service
```

Contenido:
```ini
[Unit]
Description=SYREIAX Global Backend
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/Dashboard
Environment="PATH=/var/www/Dashboard/venv/bin"
ExecStart=/var/www/Dashboard/venv/bin/python app.py
Restart=always

[Install]
WantedBy=multi-user.target
```

Activar el servicio:
```bash
sudo systemctl daemon-reload
sudo systemctl enable syreiax-backend
sudo systemctl start syreiax-backend
sudo systemctl status syreiax-backend
```

---

## 🌐 Parte 2: Configurar Nginx como Proxy Reverso

### Paso 1: Configurar Nginx

```bash
sudo nano /etc/nginx/sites-available/syreiax
```

Contenido:
```nginx
server {
    listen 80;
    server_name tu-dominio.com www.tu-dominio.com;

    # Redirigir a HTTPS (después de obtener certificado)
    # return 301 https://$server_name$request_uri;

    # Backend Flask
    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # CORS headers
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type, Authorization' always;
        
        if ($request_method = 'OPTIONS') {
            return 204;
        }
    }

    # Dashboard HTML
    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Frontend React (después de build)
    location /app/ {
        alias /var/www/Dashboard/app-movil/dist/;
        try_files $uri $uri/ /app/index.html;
    }
}
```

Activar el sitio:
```bash
sudo ln -s /etc/nginx/sites-available/syreiax /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### Paso 2: Obtener certificado SSL (Let's Encrypt)

```bash
sudo certbot --nginx -d tu-dominio.com -d www.tu-dominio.com
```

Esto configurará HTTPS automáticamente.

---

## ⚛️ Parte 3: Preparar el Frontend (React)

### Paso 1: En tu computadora local, hacer build

```powershell
cd app-movil
npm install
npm run build
```

Esto creará una carpeta `dist` con los archivos compilados.

### Paso 2: Configurar la URL del backend

Antes de hacer build, actualiza el archivo `.env` o `vite.config.ts`:

```bash
# .env
VITE_API_URL=https://tu-dominio.com
```

O edita `vite.config.ts`:
```typescript
export default defineConfig({
  // ...
  define: {
    'import.meta.env.VITE_API_URL': JSON.stringify('https://tu-dominio.com'),
  },
})
```

### Paso 3: Subir archivos al servidor

```bash
# Desde tu computadora local
scp -r app-movil/dist/* usuario@tu-servidor:/var/www/Dashboard/app-movil/dist/
```

O usa SFTP con FileZilla/WinSCP.

---

## 🔄 Parte 4: Build y Deploy Automatizado (Opcional)

Crea un script para automatizar el proceso:

```bash
# deploy.sh
#!/bin/bash

echo "🔨 Building frontend..."
cd app-movil
npm run build

echo "📤 Uploading to server..."
scp -r dist/* usuario@tu-servidor:/var/www/Dashboard/app-movil/dist/

echo "🔄 Restarting services..."
ssh usuario@tu-servidor "sudo systemctl restart syreiax-backend && sudo systemctl restart nginx"

echo "✅ Deploy completo!"
```

---

## 📱 Parte 5: Configurar PWA para Descarga

### Actualizar manifest.json

```json
{
  "name": "SYREIAX GLOBAL",
  "short_name": "SYREIAX",
  "start_url": "/app/",
  "scope": "/app/",
  "display": "standalone",
  "theme_color": "#dc2626"
}
```

### Agregar Service Worker (opcional)

Para funcionamiento offline básico.

---

## ✅ Verificación

1. **Backend:** `https://tu-dominio.com/api/reportes`
2. **Dashboard:** `https://tu-dominio.com/`
3. **App Móvil:** `https://tu-dominio.com/app/`

---

## 🔒 Seguridad Adicional

### Firewall

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### Actualizar Flask para producción

En `app.py`, asegúrate de:
```python
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
```

---

## 📝 Notas Importantes

- **HTTPS es obligatorio** para geolocalización en móviles
- **CORS** ya está configurado en el backend
- **Base de datos** se crea automáticamente en la primera ejecución
- **Logs** del backend: `sudo journalctl -u syreiax-backend -f`

---

## 🆘 Solución de Problemas

### El backend no inicia
```bash
sudo journalctl -u syreiax-backend -n 50
```

### Nginx da error
```bash
sudo nginx -t
sudo tail -f /var/log/nginx/error.log
```

### La app no carga
- Verifica que los archivos estén en `/var/www/Dashboard/app-movil/dist/`
- Verifica permisos: `sudo chown -R www-data:www-data /var/www/Dashboard`

---

## 🎉 ¡Listo!

Tu app ahora está disponible públicamente en:
- **Dashboard:** `https://tu-dominio.com`
- **App Móvil:** `https://tu-dominio.com/app/`

Cualquiera puede acceder y descargarla como PWA desde su celular.




