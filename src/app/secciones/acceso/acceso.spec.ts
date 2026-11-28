import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Sesion } from '../../nucleo/sesion';
import { Acceso } from './acceso';

describe('Acceso', () => {
  const entrar = vi.fn();
  const sesionFalsa = {
    usuario: signal(null),
    cargando: signal(false),
    correo: signal(null),
    entrar,
    registrar: vi.fn(),
    salir: vi.fn(),
  };

  beforeEach(async () => {
    entrar.mockReset();
    await TestBed.configureTestingModule({
      imports: [Acceso],
      providers: [provideRouter([]), { provide: Sesion, useValue: sesionFalsa }],
    }).compileComponents();
  });

  function crear() {
    const fixture = TestBed.createComponent(Acceso);
    fixture.detectChanges();
    return fixture;
  }

  it('con datos no válidos muestra errores y no llama a Supabase', async () => {
    const fixture = crear();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Escribe un correo válido.');
    expect(entrar).not.toHaveBeenCalled();
  });

  it('muestra el error del servidor si entrar falla', async () => {
    entrar.mockResolvedValue({ error: 'El correo o la contraseña no son correctos.' });
    const fixture = crear();
    const [correo, clave] = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
    correo.value = 'a@b.es';
    correo.dispatchEvent(new Event('input'));
    clave.value = '123456';
    clave.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('no son correctos');
  });
});
