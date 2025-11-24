# Integración de la App Móvil con el Dashboard

Este documento describe cómo integrar la app móvil con el sistema de reportes del dashboard.

## Endpoint de la API

**URL:** `POST /api/reportes/app`

**Headers:**
```
Content-Type: application/json
```

## Formato del Payload

El endpoint espera un JSON con la siguiente estructura:

```json
{
  "emergencyType": "fire",           // Tipo de emergencia (opcional)
  "locationData": {
    "latitude": 10.4715,             // Obligatorio: -90 a 90
    "longitude": -73.2701,           // Obligatorio: -180 a 180
    "altitude": 150.5                // Opcional: altitud en metros (default: 0)
  },
  "details": "Descripción detallada de la emergencia",  // Opcional
  "timestamp": "2024-01-15T10:30:00" // Opcional: fecha ISO 8601 (default: ahora)
}
```

### Campos

- **emergencyType** (opcional): Tipo de emergencia. Si está presente, el reporte se marca como alarma activa (alarma=1). Ejemplos: "fire", "medical", "police", "accident", etc.

- **locationData** (obligatorio): Objeto con las coordenadas GPS
  - **latitude** (obligatorio): Latitud entre -90 y 90 grados
  - **longitude** (obligatorio): Longitud entre -180 y 180 grados
  - **altitude** (opcional): Altitud en metros (default: 0)

- **details** (opcional): Texto descriptivo de la emergencia. Se combinará con el tipo de emergencia en la nota.

- **timestamp** (opcional): Fecha y hora en formato ISO 8601. Si no se proporciona, se usa la fecha/hora actual del servidor.

## Respuesta Exitosa

**Status Code:** `201 Created`

```json
{
  "mensaje": "Reporte recibido exitosamente",
  "id": 123,
  "reporte": {
    "id": 123,
    "fecha": "2024-01-15T10:30:00",
    "latitud": 10.4715,
    "longitud": -73.2701,
    "altitud": 150.5,
    "alarma": 1,
    "nota": "[FIRE] Descripción detallada de la emergencia"
  }
}
```

## Respuesta de Error

**Status Code:** `400 Bad Request`

```json
{
  "error": "Mensaje descriptivo del error"
}
```

### Errores Comunes

- `"Falta el campo obligatorio: locationData"` - No se proporcionó locationData
- `"Faltan campos en locationData: latitude, longitude"` - Faltan coordenadas
- `"Latitude, longitude y altitude deben ser numéricos."` - Valores no numéricos
- `"La latitud debe estar entre -90 y 90 grados."` - Latitud fuera de rango
- `"La longitud debe estar entre -180 y 180 grados."` - Longitud fuera de rango

## Ejemplo de Integración en React

```typescript
const sendReport = async (
  emergencyType: string,
  locationData: { latitude: number; longitude: number; altitude?: number },
  details: string
) => {
  const API_URL = 'http://localhost:5000/api/reportes/app'; // Cambiar por tu URL
  
  const payload = {
    emergencyType,
    locationData: {
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      altitude: locationData.altitude || 0,
    },
    details,
    timestamp: new Date().toISOString(),
  };

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Error al enviar reporte');
    }

    const data = await response.json();
    console.log('Reporte enviado exitosamente:', data);
    return data;
  } catch (error) {
    console.error('Error enviando reporte:', error);
    throw error;
  }
};

// Uso en el componente
const handleSubmit = async () => {
  try {
    // Obtener ubicación del dispositivo
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject);
    });

    await sendReport(
      emergencyType, // "fire", "medical", etc.
      {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        altitude: position.coords.altitude || 0,
      },
      details // Texto del textarea
    );

    toast.success('Reporte enviado exitosamente');
  } catch (error) {
    toast.error(`Error: ${error.message}`);
  }
};
```

## Ejemplo de Integración en el Componente EvidenceReport

Modifica la función `handleSubmit` en tu componente:

```typescript
const handleSubmit = async () => {
  if (!isCaptchaVerified) {
    toast.error('Por favor verifica que no eres un robot');
    return;
  }

  if (photos.length === 0) {
    toast.error('Agrega al menos una foto');
    return;
  }

  if (!details.trim()) {
    toast.error('Agrega detalles de la emergencia');
    return;
  }

  try {
    // Obtener ubicación GPS
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
      });
    });

    const payload = {
      emergencyType: emergencyType, // "fire", "medical", "police", etc.
      locationData: {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        altitude: position.coords.altitude || 0,
      },
      details: details,
      timestamp: new Date().toISOString(),
    };

    const response = await fetch('http://localhost:5000/api/reportes/app', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Error al enviar reporte');
    }

    const data = await response.json();
    toast.success('Reporte enviado exitosamente. Los bomberos han sido notificados.');
    navigate('/');
  } catch (error) {
    console.error('Error enviando reporte:', error);
    if (error instanceof GeolocationPositionError) {
      toast.error('No se pudo obtener la ubicación GPS. Por favor, activa el GPS.');
    } else {
      toast.error(`Error al enviar reporte: ${error.message}`);
    }
  }
};
```

## Notas Importantes

1. **CORS**: El servidor permite requests desde cualquier origen (`Access-Control-Allow-Origin: *`). En producción, considera restringir esto a dominios específicos.

2. **Ubicación GPS**: La app debe solicitar permisos de ubicación al usuario antes de enviar reportes.

3. **Fotos y Videos**: Actualmente el endpoint no procesa archivos multimedia. Las fotos/videos se pueden almacenar en un servicio externo (como S3, Firebase Storage, etc.) y solo enviar las URLs en el campo `details`.

4. **Formato de Nota**: La nota final en la base de datos se construye como:
   - Si hay `emergencyType` y `details`: `"[TIPO] detalles"`
   - Si solo hay `emergencyType`: `"[TIPO] Reporte desde app móvil"`
   - Si solo hay `details`: `"detalles"`
   - Si no hay ninguno: `"Reporte desde app móvil"`

5. **Límite de Caracteres**: La nota se limita a 500 caracteres. Si excede, se trunca.

6. **Alarma**: Si `emergencyType` está presente, el reporte se marca automáticamente como alarma activa (`alarma=1`), de lo contrario es `0`.





