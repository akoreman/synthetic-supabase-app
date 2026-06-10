import { Scope, ApiNamespace, AppSetting, RawRoute } from '@aws-blocks/blocks';
import { createClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';
import * as cdk from 'aws-cdk-lib';

const scope = new Scope('synthetic-supabase-app');

// Tracking tag for all deployed resources
cdk.Tags.of(scope).add("aws-mcp:deploy:sop", "migrate-supabase-to-blocks");

// ── Config & Secrets ────────────────────────────────────────────────
const supabaseProjectRef = new AppSetting(scope, 'supabase-project-ref', {
  value: 'original-test-project-id-12345',
});
const supabaseUrl = new AppSetting(scope, 'supabase-url', {
  value: 'https://original-test-project-id-12345.supabase.co',
});
const supabaseAnonKey = new AppSetting(scope, 'supabase-anon-key', {
  value: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder-anon-key',
});
const supabaseServiceRoleKey = new AppSetting(scope, 'supabase-service-role-key', { secret: true });

// Extra secrets detected from Supabase edge functions (process-payment)
const stripeSecretKey = new AppSetting(scope, 'stripe-secret-key', { secret: true });

// ── Auth (JWKS-based JWT verification) ──────────────────────────────
// JWKS-based auth verification (verifies Supabase JWTs without network calls to Supabase)

const ISSUER_URL = `https://${supabaseProjectRef.value}.supabase.co/auth/v1`;
const jwks = createRemoteJWKSet(
  new URL(`${ISSUER_URL}/.well-known/jwks.json`),
  { cacheMaxAge: 300_000 },
);

async function requireAuth(context: any) {
  const authHeader = context.request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing Authorization header');
  }
  const token = authHeader.slice(7);
  const header = decodeProtectedHeader(token);
  if (!header.alg || !['RS256', 'ES256'].includes(header.alg)) {
    throw new Error('Unsupported algorithm — enable asymmetric signing in Supabase');
  }
  const { payload } = await jwtVerify(token, jwks, {
    issuer: ISSUER_URL,
    audience: 'authenticated',
    algorithms: ['RS256', 'ES256'],
  });
  if (!payload.sub) throw new Error('Token missing sub claim');
  return { userId: payload.sub, email: payload.email, claims: payload };
}

// ── Supabase Clients ────────────────────────────────────────────────
async function getUserSupabaseClient(context: any) {
  const url = await supabaseUrl.get();
  const anonKey = await supabaseAnonKey.get();
  const authHeader = context.request.headers.get('authorization');
  return createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader! } },
  });
}

async function getAdminSupabaseClient() {
  const url = await supabaseUrl.get();
  const serviceKey = await supabaseServiceRoleKey.get();
  return createClient(url, serviceKey);
}

// ── API Routes ───────────────────────────────────────────────────────
export const api = new ApiNamespace(scope, 'api', (context) => ({
  async greet(name: string) {
    return { message: `Hello, ${name}!`, timestamp: Date.now() };
  },

  // Migrated from supabase/functions/process-payment
  async processPayment(amount: number, currency: string) {
    const user = await requireAuth(context);
    const key = await stripeSecretKey.get();
    // Simulated payment processing (replace with real Stripe logic)
    return {
      status: 'succeeded',
      amount,
      currency,
      id: `pi_${crypto.randomUUID()}`,
    };
  },

  // Migrated from supabase/functions/hello-world
  async helloWorld() {
    const user = await requireAuth(context);
    return { message: 'Hello from Supabase Edge Functions!' };
  },
}));

