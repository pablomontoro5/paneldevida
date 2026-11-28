import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Sesion } from '../../nucleo/sesion';

type Modo = 'entrar' | 'crear';

@Component({
  selector: 'app-acceso',
  styleUrl: './acceso.css',
  templateUrl: './acceso.html',
})
export class Acceso {
  protected readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  protected readonly modo = signal<Modo>('entrar');
  protected readonly correo = signal('');
  protected readonly contrasena = signal('');
  protected readonly enviado = signal(false); // ya se ha pulsado el botón al menos una vez
  protected readonly ocupado = signal(false);
  protected readonly errorServidor = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly errorCorreo = computed(() =>
    /^\S+@\S+\.\S+$/.test(this.correo().trim()) ? null : 'Escribe un correo válido.');
  protected readonly errorContrasena = computed(() =>
    this.contrasena().length >= 6 ? null : 'La contraseña debe tener al menos 6 caracteres.');

  protected cambiarModo(modo: Modo): void {
    this.modo.set(modo);
    this.enviado.set(false);
    this.errorServidor.set(null);
    this.aviso.set(null);
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    this.enviado.set(true);
    this.errorServidor.set(null);
    this.aviso.set(null);
    if (this.errorCorreo() || this.errorContrasena()) return;

    this.ocupado.set(true);
    const correo = this.correo().trim();
    const resultado = this.modo() === 'entrar'
      ? await this.sesion.entrar(correo, this.contrasena())
      : await this.sesion.registrar(correo, this.contrasena());
    this.ocupado.set(false);

    if (resultado.error) {
      this.errorServidor.set(resultado.error);
    } else if (resultado.faltaConfirmar) {
      this.aviso.set('Te hemos enviado un correo. Ábrelo y pulsa el enlace para activar tu cuenta.');
    } else {
      await this.router.navigateByUrl('/');
    }
  }

  protected async salir(): Promise<void> {
    await this.sesion.salir();
  }
}
