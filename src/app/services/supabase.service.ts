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
          const urlStr = typeof url === 'string' ? url : (url as Request)?.url || '';
          const isAi = urlStr.includes('ai-coach');
          const timeoutMs = isAi ? 300000 : 45000; // 5 minutes for AI generation, 45s for standard requests
          const controller = new AbortController();
          const callerSignal = options?.signal;
          const onCallerAbort = () => controller.abort();
          if (callerSignal) {
            if (callerSignal.aborted) {
              controller.abort();
            } else {
              callerSignal.addEventListener('abort', onCallerAbort, { once: true });
            }
          }
          const timeout = setTimeout(() => controller.abort(), timeoutMs);
          return fetch(url, { ...options, signal: controller.signal }).finally(() => {
            clearTimeout(timeout);
            callerSignal?.removeEventListener('abort', onCallerAbort);
          });
        },
      },
    });
  }

  get supabase(): SupabaseClient {
    return this.client;
  }
}
