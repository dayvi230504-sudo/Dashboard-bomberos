// Ejemplo actualizado del componente EvidenceReport con integración al backend
import React, { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Camera, X, ArrowLeft, Video, Shield } from 'lucide-react';
import { toast } from 'sonner';
import SireiaLogo from '@/components/SireiaLogo';
import EmergencyIcon, { EmergencyType } from '@/components/EmergencyIcon';

// Configuración de la API - cambiar según tu entorno
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';
const API_ENDPOINT = `${API_BASE_URL}/api/reportes/app`;

const EvidenceReport = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { emergencyType, locationData } = location.state || {};

  const [photos, setPhotos] = useState<string[]>([]);
  const [video, setVideo] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [details, setDetails] = useState('');
  const [isCaptchaVerified, setIsCaptchaVerified] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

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

  /**
   * Obtener la ubicación GPS del dispositivo
   */
  const getCurrentLocation = (): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocalización no está disponible en este dispositivo'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        resolve,
        (error) => {
          let errorMessage = 'No se pudo obtener la ubicación GPS.';
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Permiso de ubicación denegado. Por favor, activa el GPS en la configuración.';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Información de ubicación no disponible.';
              break;
            case error.TIMEOUT:
              errorMessage = 'Tiempo de espera agotado al obtener la ubicación.';
              break;
          }
          reject(new Error(errorMessage));
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    });
  };

  /**
   * Enviar reporte al backend
   */
  const sendReportToBackend = async (
    emergencyType: string,
    locationData: { latitude: number; longitude: number; altitude?: number },
    details: string
  ) => {
    const payload = {
      emergencyType: emergencyType,
      locationData: {
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        altitude: locationData.altitude || 0,
      },
      details: details,
      timestamp: new Date().toISOString(),
    };

    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Error desconocido' }));
      throw new Error(errorData.error || `Error HTTP ${response.status}`);
    }

    return await response.json();
  };

  /**
   * Manejar el envío del formulario
   */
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

    try {
      // Obtener ubicación GPS actual
      toast.info('Obteniendo ubicación GPS...', { duration: 2000 });
      const position = await getCurrentLocation();

      // Construir detalles con información adicional
      const detailsWithMedia = [
        details,
        photos.length > 0 && `Fotos adjuntas: ${photos.length}`,
        video && 'Video adjunto',
      ]
        .filter(Boolean)
        .join('. ');

      // Enviar reporte al backend
      toast.info('Enviando reporte...', { duration: 2000 });
      const result = await sendReportToBackend(
        emergencyType,
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          altitude: position.coords.altitude || 0,
        },
        detailsWithMedia
      );

      console.log('Reporte enviado exitosamente:', result);
      toast.success('Reporte enviado exitosamente. Los bomberos han sido notificados.');
      
      // Navegar de vuelta después de un breve delay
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
      {/* Header */}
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
        {/* Selected Emergency */}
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

        {/* CAPTCHA Verification */}
        <Card className="p-6 mb-6 border-2 border-border">
          <div className="flex flex-col gap-4">
            {/* CAPTCHA Checkbox */}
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

            {/* Important Message */}
            <div className="border-2 border-red-600 rounded-md p-3 bg-background">
              <p className="text-sm font-semibold text-center text-red-600">
                Tu reporte es importante para salvar vidas
              </p>
            </div>
          </div>
        </Card>

        {/* Evidence Section */}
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

            {/* Photos */}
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

            {/* Video */}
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

            {/* Details */}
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





