import { Fila, planificar } from './sincronizacion.logica';

const fila = (actualizado: string, valor: unknown = 1): Fila => ({ valor, actualizado });

describe('planificar', () => {
  it('no hace nada si no hay datos', () => {
    expect(planificar({}, {})).toEqual({ subir: [], bajar: [] });
  });

  it('sube lo que solo está en local', () => {
    const plan = planificar({ viajes: fila('2026-11-01T10:00:00Z') }, {});
    expect(plan).toEqual({ subir: ['viajes'], bajar: [] });
  });

  it('baja lo que solo está en la nube', () => {
    const plan = planificar({}, { viajes: fila('2026-11-01T10:00:00Z') });
    expect(plan).toEqual({ subir: [], bajar: ['viajes'] });
  });

  it('sube si lo local es más reciente', () => {
    const plan = planificar(
      { agenda: fila('2026-11-02T10:00:00Z') },
      { agenda: fila('2026-11-01T10:00:00Z') },
    );
    expect(plan).toEqual({ subir: ['agenda'], bajar: [] });
  });

  it('baja si la nube es más reciente', () => {
    const plan = planificar(
      { agenda: fila('2026-11-01T10:00:00Z') },
      { agenda: fila('2026-11-02T10:00:00Z') },
    );
    expect(plan).toEqual({ subir: [], bajar: ['agenda'] });
  });

  it('no hace nada si las fechas coinciden', () => {
    const f = '2026-11-01T10:00:00Z';
    expect(planificar({ agenda: fila(f) }, { agenda: fila(f) })).toEqual({ subir: [], bajar: [] });
  });

  it('compara instantes, no texto (distinto formato, misma hora)', () => {
    const plan = planificar(
      { agenda: fila('2026-11-01T10:00:00.000Z') },
      { agenda: fila('2026-11-01T11:00:00+01:00') },
    );
    expect(plan).toEqual({ subir: [], bajar: [] });
  });

  it('decide cada clave por separado', () => {
    const plan = planificar(
      { a: fila('2026-11-02T00:00:00Z'), b: fila('2026-11-01T00:00:00Z'), c: fila('2026-11-01T00:00:00Z') },
      { a: fila('2026-11-01T00:00:00Z'), b: fila('2026-11-02T00:00:00Z'), d: fila('2026-11-01T00:00:00Z') },
    );
    expect(plan).toEqual({ subir: ['a', 'c'], bajar: ['b', 'd'] });
  });

  it('una fecha rota pierde frente a una válida', () => {
    const plan = planificar({ x: fila('rota') }, { x: fila('2026-11-01T00:00:00Z') });
    expect(plan).toEqual({ subir: [], bajar: ['x'] });
  });
});
