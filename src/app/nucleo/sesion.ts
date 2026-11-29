import { Service, computed, inject, signal } from '@angular/core';
import { AuthError, User } from '@supabase/supabase-js';
import { Supabase } from './supabase';

// Lo que devuelven registrar() y entrar(): `error` es null si ha ido bien.
// `faltaConfirmar` es true si Supabase ha enviado un correo que hay que abrir antes de entrar.
export interface Resultado {
  error: string | null;
  faltaConfirmar?: boolean;
}

// Traduce los errores de Supabase (en inglés) a mensajes en español.
// Se mira el `code` y no el texto, porque el texto puede cambiar.
export function mensajeDeError(error: Pick<AuthError, 'code'> | null): string {
  switch (error?.code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no son correctos.';
    case 'email_not_confirmed':
      return 'Aún no has confirmado tu correo. Mira tu bandeja de entrada.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Ya existe una cuenta con ese correo. Prueba a entrar.';
    case 'weak_password':
      return 'La contraseña es demasiado débil. Usa al menos 6 caracteres.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.';
    case 'validation_failed':
    case 'email_address_invalid':
      return 'El correo no parece válido.';
    default:
      return 'No se ha podido completar la operación. Inténtalo de nuevo.';
  }
}

// Quién ha iniciado sesión. Sin cuenta, `usuario` es null y el panel funciona en modo Demo.
// Supabase guarda la sesión en el navegador, así que al recargar sigues dentro.
@Service()
export class Sesion {
  private readonly auth = inject(Supabase).cliente.auth;

  readonly usuario = signal<User | null>(null);
  // true hasta saber si había una sesión guardada (evita parpadear «Entrar» al recargar).
  readonly cargando = signal(true);
  readonly correo = computed(() => this.usuario()?.email ?? null);

  constructor() {
    this.auth.getSession().then(({ data }) => {
      this.usuario.set(data.session?.user ?? null);
      this.cargando.set(false);
    });
    // Avisa cuando alguien entra, sale o caduca la sesión (también desde otra pestaña).
    this.auth.onAuthStateChange((_evento, sesion) => {
      this.usuario.set(sesion?.user ?? null);
    });
  }

  async registrar(correo: string, contrasena: string): Promise<Resultado> {
    const { data, error } = await this.auth.signUp({ email: correo, password: contrasena });
    if (error) return { error: mensajeDeError(error) };
    // Si el proyecto exige confirmar el correo, no hay sesión hasta que se pulse el enlace.
    return { error: null, faltaConfirmar: !data.session };
  }

  async entrar(correo: string, contrasena: string): Promise<Resultado> {
    const { error } = await this.auth.signInWithPassword({ email: correo, password: contrasena });
    return { error: error ? mensajeDeError(error) : null };
  }

  async salir(): Promise<void> {
    await this.auth.signOut();
  }
}
