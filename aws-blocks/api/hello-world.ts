// Migrated from supabase/functions/hello-world/index.ts
import { requireAuth } from '../index';

export function helloWorldMethods(context: any) {
  return {
    async helloWorld() {
      const user = await requireAuth(context);
      return { message: 'Hello from Supabase Edge Functions!' };
    },
  };
}
