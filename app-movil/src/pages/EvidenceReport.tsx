import React, { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Camera, X, ArrowLeft, Video, Shield, MapPin, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import SireiaLogo from '@/components/SireiaLogo';
import EmergencyIcon from '@/components/EmergencyIcon';
import { sendReport, getCurrentLocation } from '@/services/api';
import type { EmergencyType as ET } from '@/types';

const EvidenceReport = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { emergencyType } = (location.state || {}) as { emergencyType?: ET };

  const [photos, setPhotos] = useState<string[]>([]);
  const [video, setVideo] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [isCaptchaVerified, setIsCaptchaVerified] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [usuario, setUsuario] = useState<{ id: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [manualLocation, setManualLocation] = useState<{ lat: number; lon: number } | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Obtener usuario si está autenticado
  React.useEffect(() => {
    const usuarioGuardado = localStorage.getItem('usuario');
    if (usuarioGuardado) {
      try {
        setUsuario(JSON.parse(usuarioGuardado));
      } catch (e) {
        console.error('Error parseando usuario:', e);
      }
    }
  }, []);

  if (!emergencyType) {
    navigate('/');
    return null;
  }

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const remainingSlots = 3 - photos.length;
    if (remainingSlots === 0) {
      toast.error('Máximo 3 fotos permitidas');
      return;
    }

    const filesToAdd = Array.from(files).slice(0, remainingSlots);
    filesToAdd.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotos(prev => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });

    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const handleVideoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setVideo(reader.result as string);
    };
    reader.readAsDataURL(file);

    if (videoInputRef.current) {
      videoInputRef.current.value = '';
    }
  };

  const removeVideo = () => {
    setVideo(null);
  };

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

    setIsSubmitting(true);
    setLocationError(null);

    try {
      let position: GeolocationPosition;
      
      // Intentar obtener ubicación GPS
      try {
        toast.info('Obteniendo ubicación GPS...', { duration: 2000 });
        position = await getCurrentLocation();
      } catch (locationError: any) {
        console.error('Error obteniendo ubicación:', locationError);
        
        // Si hay ubicación manual guardada, usarla
        if (manualLocation) {
          position = {
            coords: {
              latitude: manualLocation.lat,
              longitude: manualLocation.lon,
              altitude: 0,
              accuracy: 100,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
            },
            timestamp: Date.now(),
          } as GeolocationPosition;
          toast.info('Usando ubicación manual', { duration: 2000 });
        } else if (locationError.code === 'PERMISSION_DENIED' || locationError.message === 'PERMISSION_DENIED_PERMANENT') {
          // Permiso denegado - mostrar instrucciones
          setLocationError('PERMISSION_DENIED');
          setIsSubmitting(false);
          
          toast.error('Permiso de ubicación requerido', {
            description: 'Toca el botón "Solicitar Permiso" o permite la ubicación en la configuración del navegador',
            duration: 5000,
          });
          return;
        } else {
          // Otro error - permitir continuar con ubicación por defecto o mostrar opción
          setLocationError('LOCATION_ERROR');
          setIsSubmitting(false);
          
          toast.error('No se pudo obtener la ubicación', {
            description: 'Por favor, intenta de nuevo o permite el acceso a la ubicación',
            duration: 5000,
          });
          return;
        }
      }

      const detailsWithMedia = [
        details,
        photos.length > 0 && `Fotos adjuntas: ${photos.length}`,
        video && 'Video adjunto',
      ]
        .filter(Boolean)
        .join('. ');

      toast.info('Enviando reporte...', { duration: 2000 });
      const result = await sendReport({
        emergencyType,
        locationData: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          altitude: position.coords.altitude || 0,
        },
        details: detailsWithMedia,
        usuario_id: usuario?.id,
      });

      console.log('Reporte enviado exitosamente:', result);
      toast.success('Reporte enviado exitosamente. Los bomberos han sido notificados.');

      setTimeout(() => {
        navigate('/');
      }, 1500);
    } catch (error) {
      console.error('Error enviando reporte:', error);
      if (error instanceof Error) {
        toast.error(`Error: ${error.message}`);
      } else {
        toast.error('Error desconocido al enviar el reporte. Por favor, intenta de nuevo.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border p-4 shadow-sm sticky top-0 z-10">
        <div className="flex items-center gap-3 max-w-4xl mx-auto">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
            disabled={isSubmitting}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <SireiaLogo size="sm" />
          <div className="flex-1">
            <h1 className="text-lg font-bold text-foreground">Reportar Emergencia</h1>
          </div>
        </div>
      </header>

      <div className="p-4 max-w-4xl mx-auto">
        <Card className="p-4 mb-6">
          <div className="flex items-center gap-4">
            <EmergencyIcon type={emergencyType} selected={true} size="sm" />
            <div>
              <h2 className="font-semibold text-lg">Tipo de emergencia seleccionada</h2>
              <p className="text-sm text-muted-foreground">
                Agrega evidencia y detalles para ayudar a los bomberos
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6 mb-6 border-2 border-border">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4 p-4 border border-border rounded-lg bg-muted/30">
              <Checkbox
                id="captcha-verification"
                checked={isCaptchaVerified}
                onCheckedChange={(checked) => setIsCaptchaVerified(checked as boolean)}
                className="h-6 w-6"
                disabled={isSubmitting}
              />
              <label
                htmlFor="captcha-verification"
                className="flex items-center gap-3 cursor-pointer flex-1"
              >
                <span className="text-base font-medium">No soy un robot</span>
                <Shield className="w-8 h-8 text-primary ml-auto" />
              </label>
            </div>

            <div className="border-2 border-red-600 rounded-md p-3 bg-background">
              <p className="text-sm font-semibold text-center text-red-600">
                Tu reporte es importante para salvar vidas
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6 mb-6 border-2 border-emergency/20 bg-emergency/5">
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-emergency/10 p-3 rounded-full">
                <Camera className="w-6 h-6 text-emergency" />
              </div>
              <div>
                <h3 className="font-semibold text-lg">Adjuntar evidencia</h3>
                <p className="text-sm text-muted-foreground">
                  Sube hasta 3 fotos para ayudar a los bomberos.
                </p>
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium">
                  Tomar fotos ({photos.length}/3)
                </label>
                {photos.length < 3 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={isSubmitting}
                  >
                    <Camera className="w-4 h-4 mr-2" />
                    Tomar foto
                  </Button>
                )}
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={handlePhotoCapture}
                className="hidden"
                disabled={isSubmitting}
              />

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-3 mb-3">
                  {photos.map((photo, index) => (
                    <div key={index} className="relative aspect-square rounded-lg overflow-hidden bg-muted">
                      <img src={photo} alt={`Foto ${index + 1}`} className="w-full h-full object-cover" />
                      <Button
                        variant="destructive"
                        size="icon"
                        className="absolute top-1 right-1 w-6 h-6"
                        onClick={() => removePhoto(index)}
                        disabled={isSubmitting}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium">
                  Video (15 segundos)
                </label>
                {!video && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={isSubmitting}
                  >
                    <Video className="w-4 h-4 mr-2" />
                    Grabar video
                  </Button>
                )}
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                onChange={handleVideoCapture}
                className="hidden"
                disabled={isSubmitting}
              />

              {video && (
                <div className="relative aspect-video rounded-lg overflow-hidden bg-muted">
                  <video src={video} controls className="w-full h-full object-cover" />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 right-2 w-8 h-8"
                    onClick={removeVideo}
                    disabled={isSubmitting}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>

            <div>
              <label className="text-sm font-medium block mb-2">
                Agregar detalles:
              </label>
              <Textarea
                placeholder="Describe la emergencia. Ejemplo: Se escuchó un estallido, hay gente atrapada..."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={4}
                className="resize-none"
                maxLength={500}
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {details.length}/500 caracteres
              </p>
            </div>
          </div>

          {/* Mensaje de error de ubicación */}
          {locationError && (
            <Card className="p-4 mb-4 border-2 border-red-500 bg-red-50">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-red-600 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-semibold text-red-800 mb-2">Permiso de ubicación requerido</h4>
                  {locationError === 'PERMISSION_DENIED' ? (
                    <div className="text-sm text-red-700 space-y-2">
                      <p><strong>Para enviar el reporte necesitamos tu ubicación:</strong></p>
                      <ol className="list-decimal list-inside space-y-1 ml-2">
                        <li>Toca el ícono de <strong>candado</strong> o <strong>información</strong> en la barra de direcciones</li>
                        <li>Busca "Ubicación" o "Location"</li>
                        <li>Selecciona <strong>"Permitir"</strong> o <strong>"Allow"</strong></li>
                        <li>Recarga la página y vuelve a intentar</li>
                      </ol>
                      <p className="mt-2 text-xs text-red-600">
                        <strong>Alternativa:</strong> Ve a Configuración → Privacidad → Ubicación → Chrome/Safari → Permite
                      </p>
                    </div>
                  ) : (
                    <div className="text-sm text-red-700">
                      <p>No se pudo obtener tu ubicación. Verifica que:</p>
                      <ul className="list-disc list-inside space-y-1 ml-2 mt-1">
                        <li>El GPS esté activado en tu celular</li>
                        <li>Haya señal GPS disponible</li>
                        <li>El navegador tenga permiso de ubicación</li>
                      </ul>
                    </div>
                  )}
                  <Button
                    onClick={async () => {
                      setLocationError(null);
                      try {
                        const pos = await getCurrentLocation();
                        setManualLocation({
                          lat: pos.coords.latitude,
                          lon: pos.coords.longitude,
                        });
                        toast.success('Ubicación obtenida correctamente');
                      } catch (err) {
                        toast.error('Aún no se puede obtener la ubicación. Sigue las instrucciones arriba.');
                      }
                    }}
                    variant="outline"
                    size="sm"
                    className="mt-3 border-red-600 text-red-700 hover:bg-red-100"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Intentar de nuevo
                  </Button>
                </div>
              </div>
            </Card>
          )}

          <Button
            onClick={handleSubmit}
            disabled={!isCaptchaVerified || isSubmitting}
            className="w-full bg-emergency hover:bg-emergency-glow text-emergency-foreground font-semibold py-3 shadow-[var(--shadow-emergency)] disabled:opacity-50 disabled:cursor-not-allowed"
            size="lg"
          >
            {isSubmitting ? 'Enviando...' : 'ENVIAR REPORTE'}
          </Button>
        </Card>
      </div>
    </div>
  );
};

export default EvidenceReport;
