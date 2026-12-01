'use client';

import { useState } from 'react';
import { BellRing, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PanelAreas } from '@/modulos/administracion/ui/panel-areas';
import { PanelPreferencias } from '@/modulos/notificaciones/ui/panel-preferencias';

/** Configuración (ADMIN): preferencias de notificación y áreas/departamentos de la organización. */
export function PestanasConfiguracion() {
  const [pestana, setPestana] = useState<'notificaciones' | 'areas'>('notificaciones');
  return (
    <div className="space-y-5">
      <div className="inline-flex gap-1 rounded-xl border border-borde bg-panel/60 p-1" role="tablist">
        {([['notificaciones', 'Notificaciones', BellRing], ['areas', 'Áreas / departamentos', MapPin]] as const).map(([k, t, I]) => (
          <button key={k} role="tab" type="button" aria-selected={pestana === k} onClick={() => setPestana(k)}
            className={cn('flex items-center gap-2 rounded-lg px-4 py-2 text-sm transition', pestana === k ? 'bg-primario/15 font-medium text-teal-100' : 'text-atenuado hover:text-texto')}>
            <I className="size-4" />{t}
          </button>
        ))}
      </div>
      {pestana === 'notificaciones' ? <PanelPreferencias /> : <PanelAreas />}
    </div>
  );
}
