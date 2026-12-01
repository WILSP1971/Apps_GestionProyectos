import type { Metadata } from 'next';
import { Encabezado } from '@/componentes/layout/encabezado';
import { PestanasConfiguracion } from '@/modulos/configuracion/ui/pestanas-configuracion';
import { GuardaConfiguracion } from '@/modulos/notificaciones/ui/guarda-configuracion';

export const metadata: Metadata = { title: 'Configuración' };

export default function PaginaConfiguracion() {
  return (
    <GuardaConfiguracion>
      <Encabezado antetitulo="Cuenta" titulo="Configuración" descripcion="Notificaciones y áreas o departamentos de la organización." />
      <PestanasConfiguracion />
    </GuardaConfiguracion>
  );
}
