import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SireiaLogo from '@/components/SireiaLogo';
import { ArrowLeft, User, Mail, Phone, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { registerUser } from '@/services/api';

const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const telefonoFromState = (location.state as { telefono?: string })?.telefono || '';

  const [formData, setFormData] = useState({
    cedula: '',
    nombre: '',
    apellido: '',
    telefono: telefonoFromState,
    email: '',
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (telefonoFromState) {
      setFormData((prev) => ({ ...prev, telefono: telefonoFromState }));
    }
  }, [telefonoFromState]);

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    // Validaciones
    if (!formData.cedula.trim()) {
      toast.error('La cédula es obligatoria');
      return;
    }
    if (!formData.nombre.trim()) {
      toast.error('El nombre es obligatorio');
      return;
    }
    if (!formData.apellido.trim()) {
      toast.error('El apellido es obligatorio');
      return;
    }
    if (!formData.telefono.trim() || formData.telefono.length < 10) {
      toast.error('El teléfono debe tener al menos 10 dígitos');
      return;
    }

    setIsLoading(true);
    try {
      const result = await registerUser(formData);
      localStorage.setItem('usuario', JSON.stringify(result.usuario));
      toast.success(`¡Bienvenido, ${result.usuario.nombre}!`);
      navigate('/');
    } catch (error) {
      console.error('Error registrando usuario:', error);
      if (error instanceof Error) {
        toast.error(`Error: ${error.message}`);
      } else {
        toast.error('Error al registrar usuario');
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
            onClick={() => navigate('/login')}
            disabled={isLoading}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <SireiaLogo size="sm" />
          <div className="flex-1">
            <h1 className="text-lg font-bold text-gray-900">Registro</h1>
          </div>
        </div>
      </header>

      <main className="p-4 max-w-md mx-auto py-8">
        <Card className="p-6">
          <div className="flex flex-col items-center mb-6">
            <div className="bg-primary/10 p-4 rounded-full mb-4">
              <User className="w-12 h-12 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-gray-800 mb-2">
              Completa tu información
            </h2>
            <p className="text-sm text-gray-600 text-center">
              Necesitamos tus datos para registrar tus reportes
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Cédula <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  placeholder="1234567890"
                  value={formData.cedula}
                  onChange={(e) => handleChange('cedula', e.target.value.replace(/\D/g, ''))}
                  className="pl-10"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Nombre <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  placeholder="Juan"
                  value={formData.nombre}
                  onChange={(e) => handleChange('nombre', e.target.value)}
                  className="pl-10"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Apellido <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  placeholder="Pérez"
                  value={formData.apellido}
                  onChange={(e) => handleChange('apellido', e.target.value)}
                  className="pl-10"
                  disabled={isLoading}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Teléfono <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="tel"
                  placeholder="3001234567"
                  value={formData.telefono}
                  onChange={(e) => handleChange('telefono', e.target.value.replace(/\D/g, ''))}
                  className="pl-10"
                  disabled={isLoading || !!telefonoFromState}
                  maxLength={15}
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Email (opcional)
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="email"
                  placeholder="juan@example.com"
                  value={formData.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  className="pl-10"
                  disabled={isLoading}
                />
              </div>
            </div>

            <Button
              onClick={handleSubmit}
              disabled={isLoading}
              className="w-full"
              size="lg"
            >
              {isLoading ? 'Registrando...' : 'Completar registro'}
            </Button>
          </div>
        </Card>
      </main>
    </div>
  );
};

export default RegisterPage;




