# 🚀 Deploy Rápido en Contabo

## Opción 1: Deploy Manual (Más Simple)

### 1. Preparar archivos en tu computadora

```powershell
# En tu computadora local
cd Dashboard

# Crear requirements.txt si no existe
# (Ya está creado)

# Hacer build del frontend
cd app-movil
npm install
npm run build
cd ..
```

### 2. Subir archivos al servidor Contabo

**Usando WinSCP o FileZilla (más fácil):**
1. Conéctate por SFTP a tu servidor Contabo
2. Sube TODA la carpeta `Dashboard` a `/var/www/`
3. Asegúrate de incluir:
   - `app.py`
   - `requirements.txt`
   - `templates/`
   - `static/`
   - `app-movil/dist/` (después del build)

**O usando SCP desde PowerShell:**
```powershell
scp -r Dashboard usuario@tu-servidor-contabo:/var/www/
```

### 3. En el servidor Contabo (SSH)

```bash
# Conectarse
ssh usuario@tu-servidor-contabo

# Ir al directorio
cd /var/www/Dashboard

# Instalar Python y dependencias
sudo apt update
sudo apt install -y python3 python3-pip python3-venv nginx

# Crear entorno virtual
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Probar que funciona
python app.py
# (Presiona Ctrl+C después de verificar)
```

### 4. Configurar como servicio

```bash
sudo nano /etc/systemd/system/syreiax.service
```

Pega esto:
```ini
[Unit]
Description=SYREIAX Backend
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/Dashboard
Environment="PATH=/var/www/Dashboard/venv/bin"
ExecStart=/var/www/Dashboard/venv/bin/python /var/www/Dashboard/app.py
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable syreiax
sudo systemctl start syreiax
sudo systemctl status syreiax
```

### 5. Configurar Nginx

```bash
sudo nano /etc/nginx/sites-available/syreiax
```

Pega esto (reemplaza `tu-dominio.com` con tu dominio):
```nginx
server {
    listen 80;
    server_name tu-dominio.com www.tu-dominio.com;

    # Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # CORS
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type, Authorization' always;
        
        if ($request_method = 'OPTIONS') {
            return 204;
        }
    }

    # Frontend React App
    location /app/ {
        alias /var/www/Dashboard/app-movil/dist/;
        try_files $uri $uri/ /app/index.html;
        index index.html;
    }

    # Dashboard HTML
    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/syreiax /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 6. Obtener SSL (HTTPS) - IMPORTANTE para móviles

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d tu-dominio.com -d www.tu-dominio.com
```

Sigue las instrucciones. Esto es **OBLIGATORIO** para que la geolocalización funcione en móviles.

### 7. Actualizar URL del frontend

Antes de hacer build, edita `app-movil/.env` o crea uno:

```bash
# app-movil/.env
VITE_API_URL=https://tu-dominio.com
```

Luego haz build de nuevo:
```powershell
cd app-movil
npm run build
```

Y sube la carpeta `dist` de nuevo al servidor.

---

## Opción 2: Usar PM2 (Alternativa más fácil)

### Instalar PM2

```bash
sudo npm install -g pm2
```

### Iniciar con PM2

```bash
cd /var/www/Dashboard
source venv/bin/activate
pm2 start app.py --name syreiax --interpreter venv/bin/python
pm2 save
pm2 startup
```

---

## ✅ Verificar que Funciona

1. **Backend:** `http://tu-dominio.com/api/reportes`
2. **Dashboard:** `http://tu-dominio.com/`
3. **App:** `http://tu-dominio.com/app/`

---

## 📱 Compartir la App

Una vez desplegada, cualquiera puede:

1. **Abrir en el navegador:** `https://tu-dominio.com/app/`
2. **Instalar como app:**
   - Android: Menú → "Agregar a pantalla de inicio"
   - iPhone: Compartir → "Agregar a pantalla de inicio"

---

## 🔧 Comandos Útiles

```bash
# Ver logs del backend
sudo journalctl -u syreiax -f

# Reiniciar backend
sudo systemctl restart syreiax

# Ver estado
sudo systemctl status syreiax

# Ver logs de Nginx
sudo tail -f /var/log/nginx/error.log
```

---

## 🆘 Problemas Comunes

### "Puerto 5000 en uso"
```bash
sudo lsof -i :5000
sudo kill -9 PID
```

### "Permisos denegados"
```bash
sudo chown -R www-data:www-data /var/www/Dashboard
sudo chmod -R 755 /var/www/Dashboard
```

### "No encuentra módulos"
```bash
cd /var/www/Dashboard
source venv/bin/activate
pip install -r requirements.txt
```

---

## 🎉 ¡Listo!

Tu app está disponible públicamente. Comparte el link:
**https://tu-dominio.com/app/**




