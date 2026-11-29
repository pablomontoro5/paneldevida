import { TestBed } from '@angular/core/testing';
import { Supabase } from './supabase';
import { Sesion, mensajeDeError } from './sesion';

// Un «auth» falso: así las pruebas no tocan internet.
function crearAuthFalso() {
  return {
    getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    onAuthStateChange: vi.fn(),
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
}

describe('mensajeDeError', () => {
  it('traduce las credenciales incorrectas', () => {
    expect(mensajeDeError({ code: 'invalid_credentials' })).toContain('no son correctos');
  });

  it('usa un mensaje genérico para errores desconocidos', () => {
    expect(mensajeDeError({ code: 'algo_raro' })).toContain('Inténtalo de nuevo');
  });
});

describe('Sesion', () => {
  let auth: ReturnType<typeof crearAuthFalso>;
  let sesion: Sesion;

  beforeEach(() => {
    auth = crearAuthFalso();
    TestBed.configureTestingModule({
      providers: [{ provide: Supabase, useValue: { cliente: { auth } } }],
    });
    sesion = TestBed.inject(Sesion);
  });

  it('empieza sin usuario y deja de cargar al leer la sesión guardada', async () => {
    await Promise.resolve();
    await Promise.resolve();
    expect(sesion.usuario()).toBeNull();
    expect(sesion.cargando()).toBe(false);
  });

  it('entrar devuelve error traducido si falla', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } });
    const r = await sesion.entrar('a@b.es', '123456');
    expect(r.error).toContain('no son correctos');
  });

  it('entrar sin fallo no devuelve error', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect((await sesion.entrar('a@b.es', '123456')).error).toBeNull();
  });

  it('registrar avisa de que falta confirmar el correo si no hay sesión', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    const r = await sesion.registrar('a@b.es', '123456');
    expect(r).toEqual({ error: null, faltaConfirmar: true });
  });

  it('registrar con sesión inmediata no pide confirmar', async () => {
    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    expect((await sesion.registrar('a@b.es', '123456')).faltaConfirmar).toBe(false);
  });

  it('salir cierra la sesión en Supabase', async () => {
    await sesion.salir();
    expect(auth.signOut).toHaveBeenCalled();
  });
});
