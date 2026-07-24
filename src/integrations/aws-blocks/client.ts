import { registerMiddleware } from '@aws-blocks/blocks/client';
import { supabase } from '../../lib/supabase';

// Keep the Supabase token in sync for Blocks API calls
let currentToken: string | null = null;

supabase.auth.onAuthStateChange((_event, session) => {
  currentToken = session?.access_token ?? null;
});

// Also try to get the initial session
supabase.auth.getSession().then(({ data: { session } }) => {
  currentToken = session?.access_token ?? null;
});

// Attach the Supabase JWT to all Blocks API requests
registerMiddleware({
  onRequest(request) {
    if (currentToken) {
      request.headers['authorization'] = `Bearer ${currentToken}`;
    }
  },
});

export function getSupabaseToken(): string | null {
  return currentToken;
}

// Re-export the generated api for convenience
// @ts-ignore - resolved at bundle time via workspace package exports
export { api } from 'aws-blocks';
