// Lógica pura de la sincronización: decide qué claves suben a la nube y cuáles bajan.
// No usa Angular, ni internet, ni la fecha de hoy: solo compara las fechas que le damos.

// Una clave guardada: su valor y cuándo se cambió por última vez (fecha ISO).
export interface Fila {
  valor: unknown;
  actualizado: string;
}

export interface Plan {
  subir: string[]; // claves que están más nuevas aquí que en la nube
  bajar: string[]; // claves que están más nuevas en la nube que aquí
}

// Una fecha rota o ausente cuenta como «la más antigua», para que nunca gane por error.
function milisegundos(fecha: string): number {
  const ms = Date.parse(fecha);
  return Number.isNaN(ms) ? 0 : ms;
}

// Gana el cambio más reciente de cada clave. Si solo existe en un lado, se copia al otro.
// Si las dos fechas son iguales no se hace nada.
export function planificar(local: Record<string, Fila>, nube: Record<string, Fila>): Plan {
  const subir: string[] = [];
  const bajar: string[] = [];
  const claves = new Set([...Object.keys(local), ...Object.keys(nube)]);

  for (const clave of [...claves].sort()) {
    const aqui = local[clave];
    const alla = nube[clave];
    if (aqui && !alla) {
      subir.push(clave);
    } else if (alla && !aqui) {
      bajar.push(clave);
    } else if (aqui && alla) {
      const diferencia = milisegundos(aqui.actualizado) - milisegundos(alla.actualizado);
      if (diferencia > 0) subir.push(clave);
      else if (diferencia < 0) bajar.push(clave);
    }
  }
  return { subir, bajar };
}
