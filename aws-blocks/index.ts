import 'dotenv/config';
import { Scope, ApiNamespace, AppSetting, RawRoute } from '@aws-blocks/blocks';
import { createClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';

export const scope = new Scope('synthetic-supabase-app');

// ── Config & Secrets ────────────────────────────────────────────────

// Derive project ref from the Supabase URL at synth time
const _supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://original-test-project-id-12345.supabase.co';
const _projectRef = new URL(_supabaseUrl).hostname.split('.')[0];

export const supabaseProjectRef = new AppSetting(scope, 'supabase-project-ref', {
  name: '/app/synthetic-supabase-app/supabase-project-ref',
  value: _projectRef,
});
export const supabaseUrl = new AppSetting(scope, 'supabase-url', {
  name: '/app/synthetic-supabase-app/supabase-url',
  value: _supabaseUrl,
});
export const supabaseAnonKey = new AppSetting(scope, 'supabase-anon-key', {
  name: '/app/synthetic-supabase-app/supabase-anon-key',
  value: process.env.VITE_SUPABASE_ANON_KEY!,
});
// SECURITY: Service role key bypasses RLS — only accessible server-side via await .get(), never exposed to client code.
export const supabaseServiceRoleKey = new AppSetting(scope, 'supabase-service-role-key', {
  name: '/app/synthetic-supabase-app/supabase-service-role-key',
  secret: true,
});
export const stripeSecretKey = new AppSetting(scope, 'stripe-secret-key', {
  name: '/app/synthetic-supabase-app/stripe-secret-key',
  secret: true,
});

// ── Auth (JWKS-based JWT verification) ──────────────────────────────
// IMPORTANT: Auth init MUST be lazy (inside requireAuth via getJwksAndIssuer).
// Do NOT use supabaseProjectRef.value at module scope — .value is undefined at Lambda runtime.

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

export async function requireAuth(context: any) {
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
export async function getUserSupabaseClient(context: any) {
  const url = await supabaseUrl.get();
  const anonKey = await supabaseAnonKey.get();
  const authHeader = context.request.headers.get('authorization');
  return createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader! } },
  });
}

export async function getAdminSupabaseClient() {
  const url = await supabaseUrl.get();
  const serviceKey = await supabaseServiceRoleKey.get();
  return createClient(url, serviceKey);
}

// ── API & Routes (wired by per-function migration tasks) ────────────
import { helloWorldMethods } from './api/hello-world';
import { processPaymentMethods } from './api/process-payment';

// Per-function tasks will add imports from ./api/<fn>.ts and register them here.
export const api = new ApiNamespace(scope, 'api', (context) => ({
  ...helloWorldMethods(context),
  ...processPaymentMethods(context),
}));

