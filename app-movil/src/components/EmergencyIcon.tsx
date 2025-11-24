import React from 'react';
import {
  Flame,
  Car,
  Trees,
  Ban,
  AlertTriangle,
  Bug,
  Heart,
  Building2,
  AlertCircle,
  Mountain,
  Waves,
  Leaf,
  UserX,
  Users,
  Zap,
} from 'lucide-react';
import type { EmergencyType } from '../types';

interface EmergencyIconProps {
  type: EmergencyType;
  selected?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const iconMap: Record<EmergencyType, React.ComponentType<{ className?: string }>> = {
  'incendio-estructural': Flame,
  'incendio-vehicular': Car,
  'incendio-forestal': Trees,
  'quema-prohibida': Ban,
  'sustancias-peligrosas': AlertTriangle,
  'animales-peligrosos': Bug,
  'rescate-animal': Heart,
  'colapso-estructural': Building2,
  'accidente-vial-atrapamiento': AlertCircle, // Usando AlertCircle en lugar de CarCrash
  'remocion-masa': Mountain,
  'inundacion': Waves,
  'caida-arbol': Leaf,
  'rescate-suicida': UserX,
  'rescate-personas-perdidas': Users,
  'falla-electrica': Zap,
};

const colorMap: Record<EmergencyType, string> = {
  'incendio-estructural': 'bg-red-600',
  'incendio-vehicular': 'bg-red-600',
  'incendio-forestal': 'bg-red-600',
  'quema-prohibida': 'bg-red-600',
  'sustancias-peligrosas': 'bg-amber-800',
  'animales-peligrosos': 'bg-orange-500',
  'rescate-animal': 'bg-orange-500',
  'colapso-estructural': 'bg-gray-700',
  'accidente-vial-atrapamiento': 'bg-blue-700',
  'remocion-masa': 'bg-yellow-500',
  'inundacion': 'bg-yellow-500',
  'caida-arbol': 'bg-yellow-500',
  'rescate-suicida': 'bg-green-500',
  'rescate-personas-perdidas': 'bg-green-700',
  'falla-electrica': 'bg-yellow-500',
};

export const EmergencyIcon: React.FC<EmergencyIconProps> = ({
  type,
  selected = false,
  size = 'md',
  onClick,
}) => {
  const Icon = iconMap[type];
  const bgColor = colorMap[type];
  
  const sizes = {
    sm: 'w-12 h-12',
    md: 'w-16 h-16',
    lg: 'w-24 h-24',
  };

  const iconSizes = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  return (
    <div
      className={`${sizes[size]} ${bgColor} rounded-lg flex items-center justify-center ${onClick ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''} ${selected ? 'ring-4 ring-primary ring-offset-2' : ''}`}
      onClick={onClick}
    >
      <Icon className={`${iconSizes[size]} text-white`} />
    </div>
  );
};

export default EmergencyIcon;
