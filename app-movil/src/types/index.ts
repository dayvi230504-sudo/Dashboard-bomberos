export type EmergencyType = 
  | 'incendio-estructural'
  | 'incendio-vehicular'
  | 'incendio-forestal'
  | 'quema-prohibida'
  | 'sustancias-peligrosas'
  | 'animales-peligrosos'
  | 'rescate-animal'
  | 'colapso-estructural'
  | 'accidente-vial-atrapamiento'
  | 'remocion-masa'
  | 'inundacion'
  | 'caida-arbol'
  | 'rescate-suicida'
  | 'rescate-personas-perdidas'
  | 'falla-electrica';

export interface LocationData {
  latitude: number;
  longitude: number;
  altitude?: number;
}

export interface ReportPayload {
  emergencyType: EmergencyType;
  locationData: LocationData;
  details: string;
  timestamp?: string;
  usuario_id?: number;
}

export interface ReportResponse {
  mensaje: string;
  id: number;
  reporte: {
    id: number;
    fecha: string;
    latitud: number;
    longitud: number;
    altitud: number;
    alarma: number;
    nota: string;
  };
}
