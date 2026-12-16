import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type ContactCategory =
  | 'question'
  | 'bug'
  | 'account'
  | 'billing'
  | 'feature'
  | 'other';

export interface ContactSubmission {
  name: string;
  email: string;
  category: ContactCategory;
  subject: string;
  message: string;
  website?: string;
  pageContext?: string;
}

export interface ContactSubmitResult {
  success: boolean;
  ticketId?: string;
  error?: string;
  retryAfterSeconds?: number | null;
}

@Injectable({
  providedIn: 'root',
})
export class ContactService {
  private supabase = inject(SupabaseService).supabase;

  async submitMessage(payload: ContactSubmission): Promise<ContactSubmitResult> {
    try {
      const { data, error } = await this.supabase.functions.invoke('contact-notify', {
        body: payload,
      });

      const errPayload = await this.extractErrorPayload(error, data);
      if (errPayload) {
        return {
          success: false,
          error:
            errPayload.message ||
            'Your message could not be sent. Please check your details and try again.',
          retryAfterSeconds:
            typeof errPayload.retryAfterSeconds === 'number'
              ? errPayload.retryAfterSeconds
              : null,
        };
      }

      if (error) {
        return {
          success: false,
          error: error.message || 'Could not send message. Please try again shortly.',
        };
      }

      return {
        success: true,
        ticketId: typeof data?.id === 'string' ? data.id : undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Network error while sending message. Please try again.',
      };
    }
  }

  private async extractErrorPayload(error: any, data: any): Promise<any> {
    if (data && typeof data === 'object' && data.error) {
      return data;
    }
    const ctx = error?.context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        return await ctx.json();
      } catch {
        return null;
      }
    }
    return null;
  }
}
