import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SireiaLogo from '@/components/SireiaLogo';
import { ArrowLeft, Phone, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { requestVerificationCode, verifyCode } from '@/services/api';

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [telefono, setTelefono] = useState('');
  const [codigo, setCodigo] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleRequestCode = async () => {
    if (!telefono.trim() || telefono.length < 10) {
      toast.error('Ingresa un número de teléfono válido (mínimo 10 dígitos)');
      return;
    }

    setIsLoading(true);
    try {
      const result = await requestVerificationCode(telefono);
      toast.success('Código enviado. Revisa tu teléfono.');
      // En desarrollo, mostrar el código
      if (result.codigo) {
        toast.info(`Código de verificación: ${result.codigo}`, { duration: 10000 });
      }
      setStep('code');
    } catch (error) {
      console.error('Error solicitando código:', error);
      if (error instanceof Error) {
        toast.error(`Error: ${error.message}`);
      } else {
        toast.error('Error al solicitar código de verificación');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!codigo.trim() || codigo.length !== 6) {
      toast.error('Ingresa el código de 6 dígitos');
      return;
    }

    setIsLoading(true);
    try {
      const result = await verifyCode(telefono, codigo);
      
      if (result.requiere_registro) {
        // Redirigir a registro
        navigate('/registro', { state: { telefono } });
      } else {
        // Login exitoso, guardar usuario y redirigir
        localStorage.setItem('usuario', JSON.stringify(result.usuario));
        toast.success(`Bienvenido, ${result.usuario?.nombre || 'Usuario'}`);
        navigate('/');
      }
    } catch (error) {
      console.error('Error verificando código:', error);
      if (error instanceof Error) {
        toast.error(`Error: ${error.message}`);
      } else {
        toast.error('Código inválido o expirado');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      <header className="bg-white border-b border-gray-200 p-4 shadow-sm">
        <div className="max-w-md mx-auto flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
            disabled={isLoading}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <SireiaLogo size="sm" />
          <div className="flex-1">
            <h1 className="text-lg font-bold text-gray-900">Iniciar Sesión</h1>
          </div>
        </div>
      </header>

      <main className="p-4 max-w-md mx-auto py-8">
        <Card className="p-6">
          <div className="flex flex-col items-center mb-6">
            <div className="bg-primary/10 p-4 rounded-full mb-4">
              <Shield className="w-12 h-12 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-gray-800 mb-2">
              {step === 'phone' ? 'Ingresa tu teléfono' : 'Verifica tu código'}
            </h2>
            <p className="text-sm text-gray-600 text-center">
              {step === 'phone'
                ? 'Te enviaremos un código de verificación por SMS'
                : 'Ingresa el código de 6 dígitos que recibiste'}
            </p>
          </div>

          {step === 'phone' ? (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">
                  Número de teléfono
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    type="tel"
                    placeholder="3001234567"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value.replace(/\D/g, ''))}
                    className="pl-10"
                    disabled={isLoading}
                    maxLength={15}
                  />
                </div>
              </div>

              <Button
                onClick={handleRequestCode}
                disabled={isLoading || !telefono.trim()}
                className="w-full"
                size="lg"
              >
                {isLoading ? 'Enviando...' : 'Enviar código'}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">
                  Código de verificación
                </label>
                <Input
                  type="text"
                  placeholder="123456"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                  disabled={isLoading}
                  maxLength={6}
                  className="text-center text-2xl tracking-widest"
                />
              </div>

              <Button
                onClick={handleVerifyCode}
                disabled={isLoading || codigo.length !== 6}
                className="w-full"
                size="lg"
              >
                {isLoading ? 'Verificando...' : 'Verificar código'}
              </Button>

              <Button
                variant="ghost"
                onClick={() => {
                  setStep('phone');
                  setCodigo('');
                }}
                disabled={isLoading}
                className="w-full"
              >
                Cambiar número
              </Button>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
};

export default LoginPage;

