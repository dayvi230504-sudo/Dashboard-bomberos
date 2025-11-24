import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import EmergencyIcon from '@/components/EmergencyIcon';
import SireiaLogo from '@/components/SireiaLogo';
import { getCurrentLocation } from '@/services/api';
import { LogIn, User } from 'lucide-react';
import type { EmergencyType } from '@/types';

interface EmergencyTypeConfig {
  type: EmergencyType;
  label: string;
}

const emergencyTypesGroup1: EmergencyTypeConfig[] = [
  { type: 'incendio-estructural', label: 'Incendio estructural' },
  { type: 'incendio-vehicular', label: 'Incendio vehicular' },
  { type: 'incendio-forestal', label: 'Incendio forestal' },
  { type: 'quema-prohibida', label: 'Quema prohibida' },
  { type: 'sustancias-peligrosas', label: 'Sustancias peligrosas' },
  { type: 'animales-peligrosos', label: 'Animales peligrosos' },
  { type: 'rescate-animal', label: 'Rescate animal' },
  { type: 'colapso-estructural', label: 'Colapso estructural' },
  { type: 'accidente-vial-atrapamiento', label: 'Accidente vial con atrapamiento' },
];

const emergencyTypesGroup2: EmergencyTypeConfig[] = [
  { type: 'remocion-masa', label: 'Remoción en masa' },
  { type: 'inundacion', label: 'Inundación' },
  { type: 'caida-arbol', label: 'Caída de árbol' },
  { type: 'rescate-suicida', label: 'Rescate caso suicida' },
  { type: 'rescate-personas-perdidas', label: 'Rescate personas perdidas' },
  { type: 'falla-electrica', label: 'Falla eléctrica' },
];

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [location, setLocation] = useState<{ lat: number; lon: number; city?: string } | null>(null);
  const [, setIsLoading] = useState(true);
  const [usuario, setUsuario] = useState<{ id: number; nombre: string; apellido: string; telefono: string } | null>(null);

  useEffect(() => {
    // Verificar si hay usuario guardado
    const usuarioGuardado = localStorage.getItem('usuario');
    if (usuarioGuardado) {
      try {
        setUsuario(JSON.parse(usuarioGuardado));
      } catch (e) {
        console.error('Error parseando usuario:', e);
      }
    }
  }, []);

  useEffect(() => {
    // Obtener ubicación al cargar (opcional, no bloquea la app)
    getCurrentLocation()
      .then((position) => {
        setLocation({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
        setIsLoading(false);
      })
      .catch((error) => {
        console.error('Error obteniendo ubicación:', error);
        setIsLoading(false);
        // Continuar sin ubicación - la app funciona igual
        // No mostrar error al usuario, solo continuar
      });
  }, []);

  const handleEmergencySelect = (type: EmergencyType) => {
    navigate('/reportar', { state: { emergencyType: type } });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <header className="bg-white border-b border-gray-200 p-4 shadow-sm sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <SireiaLogo size="md" />
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900">SYREIAX GLOBAL</h1>
            <p className="text-sm text-gray-600">Sistema de Emergencias</p>
          </div>
          <div className="flex items-center gap-3">
            {location && (
              <div className="text-right text-xs text-gray-600">
                <div>📍 {location.lat.toFixed(4)}°</div>
                <div>{location.lon.toFixed(4)}°</div>
              </div>
            )}
            {usuario ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-full">
                <User className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-gray-700">
                  {usuario.nombre} {usuario.apellido}
                </span>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/login')}
                className="flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Iniciar Sesión
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="p-4 max-w-4xl mx-auto py-6">
        <Card className="p-6 mb-6">
          <h2 className="text-xl font-semibold mb-2 text-gray-800">Tipos de emergencia</h2>
          <p className="text-gray-600 mb-6 text-sm">
            Selecciona el tipo de emergencia que necesitas reportar
          </p>

          {/* Primera sección - 9 tipos */}
          <div className="mb-8">
            <div className="grid grid-cols-3 gap-4">
              {emergencyTypesGroup1.map(({ type, label }) => (
                <Card
                  key={type}
                  className="p-4 cursor-pointer hover:shadow-lg transition-all hover:scale-105 text-center border-2 border-transparent hover:border-primary"
                  onClick={() => handleEmergencySelect(type)}
                >
                  <div className="flex flex-col items-center gap-3">
                    <EmergencyIcon type={type} size="md" />
                    <span className="font-medium text-sm text-gray-700 leading-tight">{label}</span>
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* Segunda sección - 6 tipos */}
          <div>
            <div className="grid grid-cols-3 gap-4">
              {emergencyTypesGroup2.map(({ type, label }) => (
                <Card
                  key={type}
                  className="p-4 cursor-pointer hover:shadow-lg transition-all hover:scale-105 text-center border-2 border-transparent hover:border-primary"
                  onClick={() => handleEmergencySelect(type)}
                >
                  <div className="flex flex-col items-center gap-3">
                    <EmergencyIcon type={type} size="md" />
                    <span className="font-medium text-sm text-gray-700 leading-tight">{label}</span>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
};

export default HomePage;
