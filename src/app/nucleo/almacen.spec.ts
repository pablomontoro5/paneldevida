import { TestBed } from '@angular/core/testing';
import { Almacen } from './almacen';

describe('Almacen', () => {
  let almacen: Almacen;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    almacen = TestBed.inject(Almacen);
  });

  it('se crea', () => {
    expect(almacen).toBeTruthy();
  });

  it('devuelve el valor por defecto si no hay nada guardado', () => {
    expect(almacen.leer('tema', 'claro')).toBe('claro');
  });

  it('lee lo mismo que se ha guardado', () => {
    almacen.guardar('prioridades', ['p1', 'p3']);
    expect(almacen.leer<string[]>('prioridades', [])).toEqual(['p1', 'p3']);
  });

  it('guarda con el prefijo panelDeVida:', () => {
    almacen.guardar('tema', 'oscuro');
    expect(localStorage.getItem('panelDeVida:tema')).toBe('"oscuro"');
  });

  it('devuelve el valor por defecto si el JSON está roto', () => {
    localStorage.setItem('panelDeVida:x', '{roto');
    expect(almacen.leer('x', 42)).toBe(42);
  });
    it('exporta lo guardado, sin ultimaCopia ni claves de otras webs', () => {
    almacen.guardar('tema', 'oscuro');
    almacen.guardar('ultimaCopia', '2026-11-01T10:00:00.000Z');
    localStorage.setItem('otraWeb', 'x');

    const copia = almacen.exportar(new Date(2026, 10, 3));

    expect(copia.app).toBe('panel-de-vida');
    expect(copia.version).toBe(1);
    expect(copia.datos).toEqual({ tema: 'oscuro' });
  });

  it('al importar sustituye todo lo que había', () => {
    almacen.guardar('tema', 'claro');
    almacen.guardar('habitos', { leer: ['2026-11-02'] });

    almacen.importar({
      app: 'panel-de-vida',
      version: 1,
      fecha: '2026-11-03T09:00:00.000Z',
      datos: { tema: 'oscuro' },
    });

    expect(almacen.leer('tema', null)).toBe('oscuro');
    expect(almacen.leer('habitos', null)).toBeNull();
  });

  it('si la importación falla a mitad, deja los datos como estaban', () => {
    almacen.guardar('tema', 'claro');

    const copiaRota = {
      app: 'panel-de-vida' as const,
      version: 1 as const,
      fecha: '2026-11-03T09:00:00.000Z',
      datos: { tema: 'oscuro', roto: 10n },
    };

    expect(() => almacen.importar(copiaRota)).toThrow();
    expect(almacen.leer('tema', null)).toBe('claro');
  });

  it('al importar no pisa ultimaCopia', () => {
    almacen.guardar('ultimaCopia', '2026-11-01T10:00:00.000Z');
    const copiaAux = {
      app:'panel-de-vida' as const,
      version: 1 as const,
      fecha:'2026-11-03T09:00:00.000Z',
      datos:{ ultimaCopia: '2026-11-02T10:00:00.000Z' },
    };
    almacen.importar(copiaAux);
    expect(almacen.leer('ultimaCopia', null)).toBe('2026-11-01T10:00:00.000Z');
  });

  describe('con una cuenta', () => {
    const id = '11111111-2222-3333-4444-555555555555';

    it('guarda con el prefijo del usuario y deja la Demo aparte', () => {
      almacen.guardar('tema', 'claro');
      almacen.activarUsuario(id);
      almacen.guardar('tema', 'oscuro');

      expect(localStorage.getItem(`panelDeVida:${id}:tema`)).toBe('"oscuro"');
      expect(almacen.leer('tema', null)).toBe('oscuro');
      expect(almacen.filasDemo()['tema'].valor).toBe('claro');
    });

    it('recuerda el usuario activo entre recargas', () => {
      almacen.activarUsuario(id);
      expect(new Almacen().usuarioActivo).toBe(id);
      almacen.activarUsuario(null);
      expect(new Almacen().usuarioActivo).toBeNull();
    });

    it('la copia de la Demo no incluye los datos de los usuarios', () => {
      almacen.guardar('tema', 'claro');
      almacen.activarUsuario(id);
      almacen.guardar('viajes', []);
      almacen.activarUsuario(null);

      expect(Object.keys(almacen.exportar().datos)).toEqual(['tema']);
    });

    it('apunta la fecha de cada cambio y avisa a los oyentes', () => {
      const avisos: string[] = [];
      almacen.alGuardar((clave) => avisos.push(clave));
      almacen.guardar('viajes', [1]);

      expect(avisos).toEqual(['viajes']);
      expect(Date.parse(almacen.filas()['viajes'].actualizado)).not.toBeNaN();
    });

    it('lo que viene de fuera conserva su fecha y no avisa', () => {
      const avisos: string[] = [];
      almacen.alGuardar((clave) => avisos.push(clave));
      almacen.aplicar('viajes', [2], '2026-11-01T10:00:00.000Z');

      expect(avisos).toEqual([]);
      expect(almacen.filas()['viajes']).toEqual({ valor: [2], actualizado: '2026-11-01T10:00:00.000Z' });
    });

    it('lo guardado sin fecha cuenta como lo más antiguo y ultimaCopia no se sincroniza', () => {
      localStorage.setItem('panelDeVida:viajes', '[]');
      almacen.guardar('ultimaCopia', 'x');

      expect(almacen.filas()).toEqual({ viajes: { valor: [], actualizado: '1970-01-01T00:00:00.000Z' } });
    });

    it('sabe si un usuario ya tiene datos en este navegador', () => {
      expect(almacen.tieneDatos(id)).toBe(false);
      almacen.activarUsuario(id);
      almacen.guardar('viajes', []);
      expect(almacen.tieneDatos(id)).toBe(true);
    });
  });
});
