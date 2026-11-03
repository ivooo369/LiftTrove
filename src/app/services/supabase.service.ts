import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  private client: SupabaseClient;

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabaseKey, {
      auth: {
        flowType: 'pkce',
      },
      global: {
        fetch: (url, options) => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30000);
          return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timeout));
        },
      },
    });
  }

  get supabase(): SupabaseClient {
    return this.client;
  }
}
