import { Service } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from './supabase.config';

// Un único cliente de Supabase para toda la app.
// Se usa con inject(Supabase).cliente, igual que inject(Almacen).
@Service()
export class Supabase {
  readonly cliente: SupabaseClient = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.clavePublica);
}