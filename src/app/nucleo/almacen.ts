import { Service } from '@angular/core';
import { ArchivoCopia } from './archivo-copia.modelo';
import { Fila } from './sincronizacion.logica';

const BASE = 'panelDeVida:';
// Claves que son de este navegador y no viajan en la copia ni en la nube
// (cuándo se hizo la última copia, quién tiene la sesión y las fechas de cada cambio).
const CLAVES_LOCALES = ['ultimaCopia', 'usuarioActivo', '__fechas'];
// Para datos guardados antes de apuntar fechas: cuentan como los más antiguos.
const SIN_FECHA = '1970-01-01T00:00:00.000Z';
// Los datos de un usuario empiezan por su id (un uuid) y no deben mezclarse con los de la Demo.
const ES_DE_USUARIO = /^[0-9a-f-]{36}:/;

type Oyente = (clave: string) => void;

@Service()
export class Almacen {
  // Quién tiene sus datos activos en este navegador (null = modo Demo, sin cuenta).
  // Se guarda para saberlo nada más arrancar, antes de que Supabase confirme la sesión.
  private usuario: string | null = Almacen.leerUsuario();
  private readonly oyentes: Oyente[] = [];

  private static leerUsuario(): string | null {
    try {
      return localStorage.getItem(BASE + 'usuarioActivo');
    } catch {
      return null;
    }
  }

  get usuarioActivo(): string | null {
    return this.usuario;
  }

  // Cambia de «cajón» de datos: con id, `panelDeVida:<id>:…`; con null, el de la Demo.
  // Quien lo llame debe recargar la página: las secciones ya habían leído los datos anteriores.
  activarUsuario(id: string | null): void {
    try {
      if (id) localStorage.setItem(BASE + 'usuarioActivo', id);
      else localStorage.removeItem(BASE + 'usuarioActivo');
    } catch {
      // Si no se puede guardar, seguimos en memoria.
    }
    this.usuario = id;
  }

  // Avisa con la clave cada vez que se guarda algo (lo usa la sincronización para subirlo).
  alGuardar(oyente: Oyente): void {
    this.oyentes.push(oyente);
  }

  //Devuelve el valor guardado o "porDefecto" si no hay nada
  // si el JSON está roto o si el navegador bloquea el almacenamiento.

  leer<T>(clave: string, porDefecto: T): T {
    try {
      const texto = localStorage.getItem(this.prefijo + clave);
      return texto === null ? porDefecto : (JSON.parse(texto) as T);
    } catch {
      return porDefecto;
    }
  }

  //Guarda el valor en el almacenamiento local y apunta cuándo se ha cambiado
  guardar<T>(clave: string, valor: T): void {
    try {
      const texto = JSON.stringify(valor);
      localStorage.setItem(this.prefijo + clave, texto);
      if (!CLAVES_LOCALES.includes(clave)) {
        this.apuntarFecha(this.prefijo, clave, new Date().toISOString());
        this.oyentes.forEach((oyente) => oyente(clave));
      }
    } catch {
      //Si falla no hacemos nada
    }
  }

  // Todo lo que hay guardado con la fecha de cada clave (lo que se compara con la nube).
  filas(): Record<string, Fila> {
    return this.filasDe(this.prefijo);
  }

  // Lo mismo, pero de la Demo (sin cuenta), aunque ahora haya un usuario activo.
  filasDemo(): Record<string, Fila> {
    return this.filasDe(BASE);
  }

  // ¿Tiene ese usuario datos guardados en este navegador?
  tieneDatos(id: string): boolean {
    return this.clavesDe(`${BASE}${id}:`).length > 0;
  }

  // Guarda lo que llega de otro sitio (la nube o la Demo) con su fecha original,
  // sin avisar a los oyentes: no hay que volver a subirlo.
  aplicar(clave: string, valor: unknown, actualizado: string): void {
    localStorage.setItem(this.prefijo + clave, JSON.stringify(valor));
    this.apuntarFecha(this.prefijo, clave, actualizado);
  }

  // Todo lo que guarda el panel, listo para descargar como archivo .json.
  exportar(fecha: Date = new Date()): ArchivoCopia {
    const datos: Record<string, unknown> = {};
    try {
      for (const clave of this.clavesDe(this.prefijo)) {
        datos[clave] = JSON.parse(localStorage.getItem(this.prefijo + clave) ?? 'null');
      }
    } catch {
      // Si el almacenamiento está bloqueado, la copia sale vacía.
    }
    return { app: 'panel-de-vida', version: 1, fecha: fecha.toISOString(), datos };
  }

  // Sustituye todo lo guardado por el contenido de la copia.
  // Si algo falla a mitad (p. ej. no hay espacio), deja los datos como estaban y lanza el error.
  importar(copia: ArchivoCopia): void {
    const anteriores = this.exportar().datos;
    try {
      this.reemplazarDatos(copia.datos);
    } catch (error) {
      this.reemplazarDatos(anteriores);
      throw error;
    }
  }

  private get prefijo(): string {
    return this.usuario ? `${BASE}${this.usuario}:` : BASE;
  }

  // Claves guardadas con ese prefijo (sin el prefijo) que viajan en la copia y en la nube.
  private clavesDe(prefijo: string): string[] {
    const claves: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const clave = localStorage.key(i);
        if (!clave?.startsWith(prefijo)) continue;
        const sinPrefijo = clave.slice(prefijo.length);
        if (CLAVES_LOCALES.includes(sinPrefijo)) continue;
        if (prefijo === BASE && ES_DE_USUARIO.test(sinPrefijo)) continue;
        claves.push(sinPrefijo);
      }
    } catch {
      // Almacenamiento bloqueado: no hay claves.
    }
    return claves;
  }

  private filasDe(prefijo: string): Record<string, Fila> {
    const fechas = this.fechasDe(prefijo);
    const filas: Record<string, Fila> = {};
    for (const clave of this.clavesDe(prefijo)) {
      try {
        const valor = JSON.parse(localStorage.getItem(prefijo + clave) ?? 'null');
        filas[clave] = { valor, actualizado: fechas[clave] ?? SIN_FECHA };
      } catch {
        // Un valor roto no se sincroniza.
      }
    }
    return filas;
  }

  private fechasDe(prefijo: string): Record<string, string> {
    try {
      return JSON.parse(localStorage.getItem(prefijo + '__fechas') ?? '{}');
    } catch {
      return {};
    }
  }

  private apuntarFecha(prefijo: string, clave: string, fecha: string): void {
    const fechas = this.fechasDe(prefijo);
    fechas[clave] = fecha;
    localStorage.setItem(prefijo + '__fechas', JSON.stringify(fechas));
  }

  private reemplazarDatos(datos: Record<string, unknown>): void {
    for (const clave of this.clavesDe(this.prefijo)) {
      localStorage.removeItem(this.prefijo + clave);
    }
    localStorage.removeItem(this.prefijo + '__fechas');
    // Lo importado cuenta como un cambio de ahora: así gana a lo que haya en la nube.
    const ahora = new Date().toISOString();
    for (const [clave, valor] of Object.entries(datos)) {
      if (!CLAVES_LOCALES.includes(clave)) {
        localStorage.setItem(this.prefijo + clave, JSON.stringify(valor));
        this.apuntarFecha(this.prefijo, clave, ahora);
      }
    }
  }
}
