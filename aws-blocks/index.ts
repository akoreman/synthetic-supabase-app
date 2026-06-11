import { ApiNamespace, Scope, AppSetting, RawRoute } from '@aws-blocks/blocks';
import { createClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';
import * as cdk from 'aws-cdk-lib';

const scope = new Scope('synthetic-supabase-app');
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
const stripeSecretKey = new AppSetting(scope, 'stripe-secret-key', { secret: true });

// ── Auth (JWKS-based JWT verification) ──────────────────────────────
let _jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let _issuerUrl: string | null = null;

async function getJwksAndIssuer() {
  if (!_issuerUrl) {
    const projectRef = await supabaseProjectRef.get();
    _issuerUrl = `https://${projectRef}.supabase.co/auth/v1`;
    _jwks = createRemoteJWKSet(
      new URL(`${_issuerUrl}/.well-known/jwks.json`),
      { cacheMaxAge: 300_000 },
    );
  }
  return { jwks: _jwks!, issuerUrl: _issuerUrl };
}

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
  const { jwks, issuerUrl } = await getJwksAndIssuer();
  const { payload } = await jwtVerify(token, jwks, {
    issuer: issuerUrl,
    audience: 'authenticated',
    algorithms: ['RS256', 'ES256'],
  });
  if (!payload.sub) throw new Error('Token missing sub claim');
  return { userId: payload.sub, email: payload.email as string | undefined, claims: payload };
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

// ── API ─────────────────────────────────────────────────────────────
export const api = new ApiNamespace(scope, 'api', (context) => ({
  async greet(name: string) {
    return { message: `Hello, ${name}!`, timestamp: Date.now() };
  },
  async processPayment(amount: number, currency: string) {
    const user = await requireAuth(context);
    const supabase = await getAdminSupabaseClient();
    const key = await stripeSecretKey.get();

    if (!key) {
      throw new Error('Missing required environment variables');
    }

    // Simulated payment processing
    return {
      status: 'succeeded',
      amount,
      currency,
      id: `pi_${crypto.randomUUID()}`,
    };
  },
  async helloWorld() {
    const user = await requireAuth(context);
    const url = await supabaseUrl.get();
    const anonKey = await supabaseAnonKey.get();
    const supabase = createClient(url, anonKey);
    return { message: 'Hello from Supabase Edge Functions!' };
  },
}));

