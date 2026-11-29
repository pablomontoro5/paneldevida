import { Component, inject } from '@angular/core';
import { Sincronizador } from '../sincronizador';

// Al entrar por primera vez con una cuenta, pregunta si se sube lo que había en la Demo.
@Component({
  selector: 'app-aviso-sincronizacion',
  templateUrl: './aviso-sincronizacion.html',
  styleUrl: './aviso-sincronizacion.css',
})
export class AvisoSincronizacion {
  protected readonly sync = inject(Sincronizador);
}
