import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { Almacen } from './almacen';
import { Sesion } from './sesion';
import { Fila, planificar } from './sincronizacion.logica';
import { Supabase } from './supabase';

export type EstadoSync = 'inactivo' | 'sincronizando' | 'sincronizado' | 'sin-conexion' | 'error';

interface FilaNube {
  clave: string;
  valor: unknown;
  actualizado: string;
}

// Espera tras el último cambio antes de subirlo, para no hacer una petición por cada tecla.
const RETARDO_SUBIDA_MS = 1500;

// Mantiene los datos del usuario iguales en este navegador y en la tabla `datos` de Supabase.
// Sin cuenta no hace nada (modo Demo). Gana el cambio más reciente de cada clave.
@Service()
export class Sincronizador {
  private readonly almacen = inject(Almacen);
  private readonly sesion = inject(Sesion);
  private readonly cliente = inject(Supabase).cliente;

  readonly estado = signal<EstadoSync>('inactivo');
  // Si no es null, hay que preguntar si se sube lo que había en la Demo (cuántas claves hay).
  readonly oferta = signal<number | null>(null);

  private readonly pendientes = new Set<string>();
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private cola: Promise<unknown> = Promise.resolve();
  private escuchando = false;

  // Solo el id: así no se vuelve a sincronizar cada vez que Supabase renueva el token.
  private readonly idUsuario = computed(() => this.sesion.usuario()?.id ?? null);

  constructor() {
    effect(() => {
      if (this.sesion.cargando()) return;
      const id = this.idUsuario();
      untracked(() => void this.alCambiarSesion(id));
    });
  }

  // El usuario responde a la oferta: sube la Demo a su cuenta o empieza de cero.
  async responderOferta(subirDemo: boolean): Promise<void> {
    const id = this.sesion.usuario()?.id;
    if (!id) return;
    this.oferta.set(null);
    await this.terminarEntrada(id, subirDemo);
  }

  private async alCambiarSesion(id: string | null): Promise<void> {
    if (id === null) {
      this.estado.set('inactivo');
      // Se ha cerrado la sesión (o ha caducado): se vuelve a los datos de la Demo.
      if (this.almacen.usuarioActivo !== null) {
        this.almacen.activarUsuario(null);
        this.recargar();
      }
      return;
    }
    if (id === this.almacen.usuarioActivo) {
      this.empezarAEscuchar();
      if (await this.sincronizar()) this.recargar();
      return;
    }
    await this.primeraEntrada(id);
  }

  // Alguien con cuenta entra por primera vez (o tras haber cerrado sesión) en este navegador.
  private async primeraEntrada(id: string): Promise<void> {
    let nube: Record<string, Fila>;
    try {
      this.estado.set('sincronizando');
      nube = await this.leerNube();
    } catch {
      // Sin poder mirar la nube no cambiamos de datos: se volverá a intentar al recargar.
      this.estado.set(navigator.onLine ? 'error' : 'sin-conexion');
      return;
    }
    const hayDemo = Object.keys(this.almacen.filasDemo()).length > 0;
    const cuentaVacia = Object.keys(nube).length === 0 && !this.almacen.tieneDatos(id);
    if (hayDemo && cuentaVacia) {
      this.estado.set('inactivo');
      this.oferta.set(Object.keys(this.almacen.filasDemo()).length);
      return;
    }
    await this.terminarEntrada(id, false);
  }

  private async terminarEntrada(id: string, subirDemo: boolean): Promise<void> {
    const demo = this.almacen.filasDemo();
    this.almacen.activarUsuario(id);
    if (subirDemo) {
      for (const [clave, fila] of Object.entries(demo)) {
        this.almacen.aplicar(clave, fila.valor, fila.actualizado);
      }
    }
    await this.sincronizar();
    // Las secciones ya habían leído los datos de la Demo: se recargan para leer los de la cuenta.
    this.recargar();
  }

  // Compara todo con la nube: sube lo local más nuevo y baja lo de la nube más nuevo.
  // Devuelve true si ha bajado algo (entonces hay que recargar para que se vea).
  async sincronizar(): Promise<boolean> {
    const hecho = this.cola.then(() => this.sincronizarYa());
    this.cola = hecho.catch(() => undefined);
    return hecho;
  }

  private async sincronizarYa(): Promise<boolean> {
    const id = this.sesion.usuario()?.id;
    if (!id || id !== this.almacen.usuarioActivo) return false;
    if (!navigator.onLine) {
      this.estado.set('sin-conexion');
      return false;
    }
    this.estado.set('sincronizando');
    try {
      const nube = await this.leerNube();
      const local = this.almacen.filas();
      const plan = planificar(local, nube);
      await this.subir(id, plan.subir.map((clave) => ({ clave, ...local[clave] })));
      for (const clave of plan.bajar) {
        this.almacen.aplicar(clave, nube[clave].valor, nube[clave].actualizado);
      }
      this.estado.set('sincronizado');
      return plan.bajar.length > 0;
    } catch {
      this.estado.set(navigator.onLine ? 'error' : 'sin-conexion');
      return false;
    }
  }

  private async leerNube(): Promise<Record<string, Fila>> {
    const { data, error } = await this.cliente.from('datos').select('clave, valor, actualizado');
    if (error) throw error;
    const nube: Record<string, Fila> = {};
    for (const fila of (data ?? []) as FilaNube[]) {
      nube[fila.clave] = { valor: fila.valor, actualizado: fila.actualizado };
    }
    return nube;
  }

  private async subir(id: string, filas: FilaNube[]): Promise<void> {
    if (filas.length === 0) return;
    const { error } = await this.cliente
      .from('datos')
      .upsert(filas.map((f) => ({ usuario_id: id, ...f })), { onConflict: 'usuario_id,clave' });
    if (error) throw error;
  }

  // Cada cambio se sube un momento después; y al volver la conexión se compara todo otra vez.
  private empezarAEscuchar(): void {
    if (this.escuchando) return;
    this.escuchando = true;
    this.almacen.alGuardar((clave) => {
      if (!this.sesion.usuario() || this.almacen.usuarioActivo === null) return;
      this.pendientes.add(clave);
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => void this.subirPendientes(), RETARDO_SUBIDA_MS);
    });
    window.addEventListener('online', async () => {
      if (await this.sincronizar()) this.recargar();
    });
    window.addEventListener('offline', () => this.estado.set('sin-conexion'));
  }

  private async subirPendientes(): Promise<void> {
    const id = this.sesion.usuario()?.id;
    const claves = [...this.pendientes];
    this.pendientes.clear();
    if (!id || claves.length === 0) return;
    if (!navigator.onLine) {
      this.estado.set('sin-conexion'); // al volver la conexión se comparará todo
      return;
    }
    const local = this.almacen.filas();
    try {
      this.estado.set('sincronizando');
      await this.subir(id, claves.filter((c) => local[c]).map((clave) => ({ clave, ...local[clave] })));
      this.estado.set('sincronizado');
    } catch {
      this.estado.set('error');
    }
  }

  protected recargar(): void {
    document.location.reload();
  }
}
