import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Almacen } from './almacen';
import { Sesion } from './sesion';
import { Sincronizador } from './sincronizador';
import { Supabase } from './supabase';

const ID = '11111111-2222-3333-4444-555555555555';

// Una «nube» falsa en memoria: las pruebas no tocan internet.
function crearNubeFalsa(filas: { clave: string; valor: unknown; actualizado: string }[]) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const select = vi.fn().mockResolvedValue({ data: filas, error: null });
  return { upsert, select, cliente: { from: () => ({ select, upsert }) } };
}

class SincronizadorPrueba extends Sincronizador {
  recargas = 0;
  protected override recargar(): void {
    this.recargas++;
  }
}

describe('Sincronizador', () => {
  const usuario = signal<{ id: string } | null>(null);
  const cargando = signal(false);

  function crear(nube: ReturnType<typeof crearNubeFalsa>, usuarioActivo: string | null = null) {
    if (usuarioActivo) localStorage.setItem('panelDeVida:usuarioActivo', usuarioActivo);
    TestBed.configureTestingModule({
      providers: [
        { provide: Supabase, useValue: { cliente: nube.cliente } },
        { provide: Sesion, useValue: { usuario, cargando } },
        { provide: Sincronizador, useClass: SincronizadorPrueba },
      ],
    });
    return {
      sync: TestBed.inject(Sincronizador) as SincronizadorPrueba,
      almacen: TestBed.inject(Almacen),
    };
  }

  beforeEach(() => {
    localStorage.clear();
    usuario.set(null);
    cargando.set(false);
  });

  afterEach(() => localStorage.clear());

  it('sin cuenta no toca la nube', () => {
    const nube = crearNubeFalsa([]);
    crear(nube);
    TestBed.tick();
    expect(nube.select).not.toHaveBeenCalled();
  });

  it('ofrece subir la Demo si la cuenta está vacía', async () => {
    const nube = crearNubeFalsa([]);
    const { sync, almacen } = crear(nube);
    almacen.guardar('viajes', [1]);
    usuario.set({ id: ID });
    TestBed.tick();
    await vi.waitFor(() => expect(sync.oferta()).toBe(1));
    expect(almacen.usuarioActivo).toBeNull();
  });

  it('al aceptar, sube la Demo a la cuenta y recarga', async () => {
    const nube = crearNubeFalsa([]);
    const { sync, almacen } = crear(nube);
    almacen.guardar('viajes', [1]);
    usuario.set({ id: ID });
    TestBed.tick();
    await vi.waitFor(() => expect(sync.oferta()).toBe(1));

    await sync.responderOferta(true);

    expect(almacen.usuarioActivo).toBe(ID);
    expect(localStorage.getItem(`panelDeVida:${ID}:viajes`)).toBe('[1]');
    expect(nube.upsert).toHaveBeenCalledOnce();
    expect(nube.upsert.mock.calls[0][0][0]).toMatchObject({ usuario_id: ID, clave: 'viajes', valor: [1] });
    expect(sync.recargas).toBe(1);
    expect(sync.oferta()).toBeNull();
  });

  it('al rechazar, empieza de cero sin subir nada', async () => {
    const nube = crearNubeFalsa([]);
    const { sync, almacen } = crear(nube);
    almacen.guardar('viajes', [1]);
    usuario.set({ id: ID });
    TestBed.tick();
    await vi.waitFor(() => expect(sync.oferta()).toBe(1));

    await sync.responderOferta(false);

    expect(nube.upsert).not.toHaveBeenCalled();
    expect(almacen.filas()).toEqual({});
  });

  it('si la cuenta ya tiene datos en la nube, los baja sin preguntar', async () => {
    const nube = crearNubeFalsa([{ clave: 'viajes', valor: [9], actualizado: '2026-11-01T10:00:00Z' }]);
    const { sync, almacen } = crear(nube);
    almacen.guardar('viajes', [1]);
    usuario.set({ id: ID });
    TestBed.tick();

    await vi.waitFor(() => expect(sync.recargas).toBe(1));
    expect(sync.oferta()).toBeNull();
    expect(localStorage.getItem(`panelDeVida:${ID}:viajes`)).toBe('[9]');
  });

  it('con la sesión ya activa, sube lo local más nuevo y no recarga', async () => {
    const nube = crearNubeFalsa([{ clave: 'viajes', valor: [1], actualizado: '2026-11-01T10:00:00Z' }]);
    const { sync, almacen } = crear(nube, ID);
    almacen.aplicar('viajes', [2], '2026-11-02T10:00:00Z');
    usuario.set({ id: ID });
    TestBed.tick();

    await vi.waitFor(() => expect(sync.estado()).toBe('sincronizado'));
    expect(nube.upsert.mock.calls[0][0][0]).toMatchObject({ clave: 'viajes', valor: [2] });
    expect(sync.recargas).toBe(0);
  });

  it('con la sesión ya activa, baja lo de la nube más nuevo y recarga', async () => {
    const nube = crearNubeFalsa([{ clave: 'viajes', valor: [3], actualizado: '2026-11-03T10:00:00Z' }]);
    const { sync, almacen } = crear(nube, ID);
    almacen.aplicar('viajes', [2], '2026-11-02T10:00:00Z');
    usuario.set({ id: ID });
    TestBed.tick();

    await vi.waitFor(() => expect(sync.recargas).toBe(1));
    expect(almacen.leer('viajes', null)).toEqual([3]);
    expect(nube.upsert).not.toHaveBeenCalled();
  });

  it('si se cierra la sesión, vuelve a la Demo y recarga', async () => {
    const nube = crearNubeFalsa([]);
    const { sync, almacen } = crear(nube, ID);
    TestBed.tick();

    await vi.waitFor(() => expect(sync.recargas).toBe(1));
    expect(almacen.usuarioActivo).toBeNull();
  });

  it('si la nube falla, marca error y no cambia de datos', async () => {
    const nube = crearNubeFalsa([]);
    nube.select.mockRejectedValue(new Error('sin red'));
    const { sync, almacen } = crear(nube);
    almacen.guardar('viajes', [1]);
    usuario.set({ id: ID });
    TestBed.tick();

    await vi.waitFor(() => expect(sync.estado()).toBe('error'));
    expect(almacen.usuarioActivo).toBeNull();
    expect(sync.oferta()).toBeNull();
  });
});
