# 🚀 Inicio Rápido - Deploy en Contabo

## ⚡ Pasos Rápidos (5 minutos)

### 1. En tu computadora local

```powershell
# Ejecuta el script de build
.\build-y-deploy.ps1

# Cuando te pida la URL, ingresa:
# https://tu-dominio-contabo.com
```

Esto creará la carpeta `app-movil/dist` lista para subir.

### 2. Subir archivos a Contabo

**Opción A: WinSCP (Recomendado - Más fácil)**
1. Descarga WinSCP: https://winscp.net
2. Conéctate a tu servidor Contabo por SFTP
3. Sube TODA la carpeta `Dashboard` a `/var/www/`

**Opción B: SCP desde PowerShell**
```powershell
scp -r Dashboard usuario@tu-servidor:/var/www/
```

### 3. En el servidor Contabo (SSH)

```bash
# Conectarse
ssh usuario@tu-servidor-contabo

# Instalar dependencias
cd /var/www/Dashboard
sudo apt update
sudo apt install -y python3 python3-pip python3-venv nginx

# Configurar Python
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Crear servicio
sudo nano /etc/systemd/system/syreiax.service
```

Pega esto en el archivo:
```ini
[Unit]
Description=SYREIAX Backend
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/Dashboard
Environment="PATH=/var/www/Dashboard/venv/bin"
Environment="FLASK_DEBUG=false"
ExecStart=/var/www/Dashboard/venv/bin/python /var/www/Dashboard/app.py
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
# Activar servicio
sudo systemctl daemon-reload
sudo systemctl enable syreiax
sudo systemctl start syreiax
```

### 4. Configurar Nginx

```bash
sudo nano /etc/nginx/sites-available/syreiax
```

Pega esto (reemplaza `tu-dominio.com`):
```nginx
server {
    listen 80;
    server_name tu-dominio.com www.tu-dominio.com;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type, Authorization' always;
        
        if ($request_method = 'OPTIONS') {
            return 204;
        }
    }

    location /app/ {
        alias /var/www/Dashboard/app-movil/dist/;
        try_files $uri $uri/ /app/index.html;
    }

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/syreiax /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 5. Obtener HTTPS (OBLIGATORIO para móviles)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d tu-dominio.com -d www.tu-dominio.com
```

Sigue las instrucciones. Esto es **NECESARIO** para que funcione en celulares.

### 6. Verificar permisos

```bash
sudo chown -R www-data:www-data /var/www/Dashboard
sudo chmod -R 755 /var/www/Dashboard
```

---

## ✅ Verificar

1. **Backend:** `https://tu-dominio.com/api/reportes`
2. **Dashboard:** `https://tu-dominio.com/`
3. **App:** `https://tu-dominio.com/app/`

---

## 📱 Compartir

Cualquiera puede acceder a:
**https://tu-dominio.com/app/**

Y descargarla como app desde su celular.

---

## 🔧 Comandos Útiles

```bash
# Ver logs
sudo journalctl -u syreiax -f

# Reiniciar
sudo systemctl restart syreiax

# Estado
sudo systemctl status syreiax
```

---

## 🆘 Problemas?

Ver `DEPLOY_RAPIDO.md` para solución de problemas detallada.




