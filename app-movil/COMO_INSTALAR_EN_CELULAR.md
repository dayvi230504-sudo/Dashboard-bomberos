# 📱 Cómo Instalar la App en tu Celular

## Opción 1: Acceso desde el Navegador (Más Rápido)

### Paso 1: Obtener la IP de tu computadora

**En Windows:**
1. Abre PowerShell o CMD
2. Escribe: `ipconfig`
3. Busca "Dirección IPv4" (ejemplo: `192.168.1.100`)

### Paso 2: Iniciar el servidor de desarrollo

```powershell
cd app-movil
npm run dev
```

El servidor mostrará algo como:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.1.100:5173/
```

### Paso 3: Acceder desde tu celular

1. **Asegúrate de que tu celular esté en la misma red WiFi que tu computadora**

2. **Abre el navegador en tu celular** (Chrome, Safari, etc.)

3. **Escribe la dirección Network** que apareció en el paso 2:
   ```
   http://192.168.1.100:5173
   ```
   (Reemplaza `192.168.1.100` con la IP de tu computadora)

4. **La app debería cargar en tu celular**

### Paso 4: Agregar a la pantalla de inicio (PWA)

**En Android (Chrome):**
1. Abre el menú (3 puntos) → "Agregar a pantalla de inicio"
2. Confirma y la app aparecerá como una app instalada

**En iPhone (Safari):**
1. Toca el botón de compartir (cuadrado con flecha)
2. Selecciona "Agregar a pantalla de inicio"
3. Confirma y la app aparecerá en tu pantalla de inicio

---

## Opción 2: Build de Producción (Más Permanente)

### Paso 1: Compilar la app

```powershell
cd app-movil
npm run build
```

Esto creará una carpeta `dist` con los archivos compilados.

### Paso 2: Servir los archivos

**Opción A: Usar Python (si está instalado)**
```powershell
cd dist
python -m http.server 8080
```

**Opción B: Usar Node.js (http-server)**
```powershell
npm install -g http-server
cd dist
http-server -p 8080 --host 0.0.0.0
```

### Paso 3: Acceder desde el celular

1. Obtén la IP de tu computadora (como en la Opción 1)
2. En tu celular, abre: `http://TU_IP:8080`
3. Agrega a la pantalla de inicio como en la Opción 1

---

## Opción 3: Desplegar en Internet (Acceso desde cualquier lugar)

### Usar Vercel (Gratis y Fácil)

1. **Instala Vercel CLI:**
   ```powershell
   npm install -g vercel
   ```

2. **En la carpeta app-movil, ejecuta:**
   ```powershell
   vercel
   ```

3. **Sigue las instrucciones** y obtendrás una URL pública

4. **Accede desde cualquier dispositivo** usando esa URL

### Usar Netlify (Alternativa)

1. Ve a [netlify.com](https://netlify.com)
2. Arrastra la carpeta `dist` (después de hacer build)
3. Obtendrás una URL pública automáticamente

---

## 🔧 Solución de Problemas

### No puedo acceder desde el celular

1. **Verifica que ambos dispositivos estén en la misma WiFi**
2. **Desactiva el firewall temporalmente** o permite el puerto 5173
3. **Usa la IP correcta** (verifica con `ipconfig`)

### El firewall bloquea la conexión

**En Windows:**
1. Ve a "Firewall de Windows Defender"
2. "Permitir una aplicación"
3. Agrega Node.js o Python según uses

### La app no se instala como PWA

1. Asegúrate de acceder vía HTTPS (o localhost)
2. Verifica que el `manifest.json` esté cargando correctamente
3. En Android, algunos navegadores no soportan PWA

---

## 📝 Notas Importantes

- **Para desarrollo:** Usa la Opción 1 (más rápida, se actualiza automáticamente)
- **Para producción:** Usa la Opción 2 o 3
- **El backend debe estar corriendo** en tu computadora o en un servidor accesible
- **Actualiza la URL del backend** en `.env` o `vite.config.ts` si cambias de red

---

## 🚀 Acceso Rápido

**Para desarrollo diario:**
1. Inicia el backend: `python app.py`
2. Inicia el frontend: `cd app-movil && npm run dev`
3. Accede desde el celular usando la IP de red mostrada
4. Agrega a pantalla de inicio

¡Listo! Ya tienes la app en tu celular 🎉




