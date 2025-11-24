import type { ReportPayload, ReportResponse } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API_ENDPOINT = `${API_BASE_URL}/api/reportes/app`;

interface VerificationCodeResponse {
  mensaje: string;
  codigo?: string; // Solo en desarrollo
}

interface VerifyCodeResponse {
  mensaje: string;
  requiere_registro: boolean;
  telefono?: string;
  usuario?: {
    id: number;
    nombre: string;
    apellido: string;
    telefono: string;
  };
}

interface RegisterPayload {
  cedula: string;
  nombre: string;
  apellido: string;
  telefono: string;
  email?: string;
}

interface RegisterResponse {
  mensaje: string;
  usuario: {
    id: number;
    nombre: string;
    apellido: string;
    telefono: string;
  };
}

export const sendReport = async (payload: ReportPayload): Promise<ReportResponse> => {
  const response = await fetch(API_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    throw new Error(error.error || `Error HTTP ${response.status}`);
  }

  return await response.json();
};

export const getCurrentLocation = (): Promise<GeolocationPosition> => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocalización no está disponible en este dispositivo'));
      return;
    }

    // Verificar si el permiso fue denegado previamente
    if (navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then((result) => {
        if (result.state === 'denied') {
          reject(new Error('PERMISSION_DENIED_PERMANENT'));
          return;
        }
        requestLocation();
      }).catch(() => {
        // Si no soporta permissions API, intentar directamente
        requestLocation();
      });
    } else {
      requestLocation();
    }

    function requestLocation() {
      navigator.geolocation.getCurrentPosition(
        resolve,
        (error) => {
          let errorMessage = 'No se pudo obtener la ubicación GPS.';
          let errorCode = 'UNKNOWN';
          
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'PERMISSION_DENIED';
              errorCode = 'PERMISSION_DENIED';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Información de ubicación no disponible. Verifica que el GPS esté activado.';
              errorCode = 'POSITION_UNAVAILABLE';
              break;
            case error.TIMEOUT:
              errorMessage = 'Tiempo de espera agotado. Intenta de nuevo.';
              errorCode = 'TIMEOUT';
              break;
          }
          
          const customError = new Error(errorMessage);
          (customError as any).code = errorCode;
          reject(customError);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000, // Aumentado a 15 segundos
          maximumAge: 60000, // Aceptar ubicación de hasta 1 minuto
        }
      );
    }
  });
};

export const requestVerificationCode = async (telefono: string): Promise<VerificationCodeResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/auth/solicitar-codigo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ telefono }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    throw new Error(error.error || `Error HTTP ${response.status}`);
  }

  return await response.json();
};

export const verifyCode = async (telefono: string, codigo: string): Promise<VerifyCodeResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/auth/verificar-codigo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ telefono, codigo }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    throw new Error(error.error || `Error HTTP ${response.status}`);
  }

  return await response.json();
};

export const registerUser = async (payload: RegisterPayload): Promise<RegisterResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/auth/registro`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    throw new Error(error.error || `Error HTTP ${response.status}`);
  }

  return await response.json();
};
