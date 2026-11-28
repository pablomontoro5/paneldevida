import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvisoSincronizacion } from './aviso-sincronizacion';
import { Sincronizador } from '../sincronizador';

describe('AvisoSincronizacion', () => {
  const oferta = signal<number | null>(null);
  const responderOferta = vi.fn();

  function crear() {
    TestBed.configureTestingModule({
      providers: [{ provide: Sincronizador, useValue: { oferta, responderOferta } }],
    });
    const fixture = TestBed.createComponent(AvisoSincronizacion);
    fixture.detectChanges();
    return fixture;
  }

  it('no muestra nada si no hay oferta', () => {
    oferta.set(null);
    expect(crear().nativeElement.querySelector('.aviso')).toBeNull();
  });

  it('pregunta y responde al pulsar los botones', () => {
    oferta.set(3);
    const fixture = crear();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('3 apartados');

    const [subir, vacio] = Array.from(el.querySelectorAll('button'));
    subir.click();
    vacio.click();
    expect(responderOferta).toHaveBeenNthCalledWith(1, true);
    expect(responderOferta).toHaveBeenNthCalledWith(2, false);
  });
});
