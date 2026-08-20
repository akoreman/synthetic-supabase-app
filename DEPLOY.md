# Deploy to AWS

This branch uses [AWS Blocks](https://docs.aws.amazon.com/blocks/) to deploy your app. The `aws-blocks/` directory contains the infrastructure definition. Follow these steps to deploy it to your AWS account.

## 1. Prerequisites

Verify the following tools are installed:

- **Node.js** >= 22 (`node --version`)
- **AWS CLI** v2 (`aws --version`) — v2.22+ recommended for the simplest login flow
- **AWS CDK CLI** (`npx cdk --version`, or install globally: `npm install -g aws-cdk`)
- **pnpm** (this app uses it): must be on your PATH for the whole deploy — the CDK Lambda bundler invokes `pnpm` by name while bundling, so a one-off `npx pnpm` isn't enough. Enable it with `corepack enable` (ships with Node), then verify `pnpm --version`.

If any are missing, install them before proceeding.

## 2. AWS Authentication

```sh
aws login --profile aws-migrate --region us-east-1
```

This opens a browser window. Sign in with your Builder ID (the same one you used with the AWS web migration tool), then select your AWS account and role when prompted.

<details>
<summary>If <code>aws login</code> is not recognized (AWS CLI older than 2.22)</summary>

**Option A — SSO login (AWS CLI 2.0+):**

```sh
aws configure sso --profile aws-migrate
# When prompted: start URL = your org's SSO URL, region = us-east-1
aws sso login --profile aws-migrate
```

**Option B — IAM access keys (any version):**

```sh
aws configure --profile aws-migrate
```

Enter your Access Key ID, Secret Access Key, and region (`us-east-1`). Create keys in the [IAM console](https://console.aws.amazon.com/iam/home#/security_credentials) if needed.
</details>

Verify authentication:

```sh
aws sts get-caller-identity --profile aws-migrate
```

Then set the profile for this session:

```sh
export AWS_PROFILE=aws-migrate
```

## 3. Bootstrap CDK (first-time only)

If this is your first CDK deployment to this account/region, install dependencies and bootstrap from the project root:

```sh
pnpm install
npx cdk bootstrap
```

If you see "Environment aws://ACCOUNT/REGION is already bootstrapped", skip this step.

## 4. Verify frontend environment variables

The frontend reads Supabase config via `import.meta.env.VITE_*` at **build time** (Vite bakes them into the JS bundle). The `.env` file should already contain real values — verify they are correct:

```sh
cat .env | grep VITE_SUPABASE
```

Expected: `VITE_SUPABASE_URL` set to your project URL, and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY` in legacy projects) set to your key. If any value is missing or contains a placeholder like `YOUR_PROJECT`, update it before deploying — otherwise the app will crash at runtime.

> **Where to find these**: Supabase Dashboard → Settings → API → Project URL and publishable key.

## 5. Deploy

From the project root:

```sh
pnpm install
pnpm run deploy
```

This is the app's AWS Blocks deploy: it regenerates the browser client from your backend, provisions the backend (Lambda API + SSM secrets), uploads the built site to S3 + CloudFront, and writes the runtime config. If the `deploy` script is missing from `package.json`, run it directly:

```sh
npx tsx aws-blocks/scripts/deploy.ts
```

Do **not** run a bare `cdk deploy` or `aws s3 sync` — those skip the client-generation and config-write steps the deploy performs.

## 6. Set secrets

If the app declares `AppSetting({ secret: true })` blocks in `aws-blocks/index.ts`, set each value in SSM Parameter Store. Secrets are namespaced under `/app/synthetic-supabase-app/`:

```sh
aws ssm put-parameter --name /app/synthetic-supabase-app/supabase-service-role-key --type SecureString --value '<your-service-role-key>' --overwrite

# Any additional secrets (Stripe, API keys, etc.) — check aws-blocks/index.ts for AppSetting({ secret: true })
# aws ssm put-parameter --name /app/synthetic-supabase-app/<setting-id> --type SecureString --value '<value>' --overwrite
```

> **Where to find these values:**
> - **Supabase service role key**: Supabase Dashboard → Settings → API → service_role key (or `sb_secret_` prefixed key)
> - **Other secrets**: Check your original .env files or the service dashboards

Apps with no `{ secret: true }` AppSettings can skip this step.

## 7. Verify

CDK prints the CloudFront URL when the deploy completes. Open it in a browser — the app should load.

### Post-deployment checklist

1. **Update Supabase Site URL**: Go to Supabase Dashboard → Authentication → URL Configuration → set **Site URL** to your CloudFront distribution URL. This ensures confirmation/reset emails redirect to the correct domain.

2. **Update webhook URLs**: If the app has webhook handlers (e.g., Stripe), update the webhook endpoint URL in the provider's dashboard to point at the new path.

3. **Enable Bedrock model access** (if AI features): AWS Console → Bedrock → Model access → enable the model(s) used by the app.

4. **Test auth flow**: Sign in through the app and verify protected routes/API calls work.

5. **Test edge function equivalents**: Verify each migrated function works by triggering it through the UI (the Supabase JWT is forwarded to the Blocks backend for verification).

## Teardown (if needed)

To remove all deployed resources, run from the project root:

```sh
npx cdk destroy --all
```

This removes the AWS infrastructure only. Your Supabase project (database, auth, storage) is unaffected.

---

## Next Steps

### Set up cost monitoring

We recommend setting up a budget to avoid unexpected AWS charges. If you're using an AI coding assistant with the [AWS Agent Toolkit](https://github.com/aws/agent-toolkit-for-aws), ask it:

> "Help me set up an AWS budget for my deployed app"

The toolkit's **aws-billing-and-cost-management** skill will work with you to determine an appropriate budget amount and create alerts. Without the toolkit, see the [AWS Budgets documentation](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).

### Harden the CloudFront distribution

Once the deployment completes and the CloudFront distribution exists, consider hardening it for defense in depth. It's public-facing, so it benefits from a WAF WebACL (SQL injection, XSS, bot traffic), a Response Headers Policy (HSTS, CSP, X-Frame-Options, X-Content-Type-Options), ACM certificates for a custom domain, and logging (WAF logs + CloudFront access logs) for monitoring and incident investigation.

If you're using an AI coding assistant, ask it:

> "Harden my CloudFront distribution: attach a WAF WebACL with logging, add a Response Headers Policy with security headers, set up ACM for a custom domain, and enable CloudFront access logs."

These are outside the cost estimate generated earlier and may incur extra charges — see [https://calculator.aws](https://calculator.aws) for pricing. Review and confirm each change before it's applied.

## Troubleshooting

### Authentication fails or credentials expired

Re-run the authentication step from section 2.

### CDK bootstrap error

- "Access Denied": your IAM identity needs CloudFormation, S3, and IAM permissions — use an admin role for first-time setup.
- "already bootstrapped": safe to skip.

### Deploy fails part-way

CDK rolls back automatically. Read the error from the CloudFormation events output, fix it, and re-run the deploy — it is idempotent.

### Permission errors during deploy

Your identity needs CloudFormation, S3, CloudFront, Lambda, IAM, and SSM permissions. `AdministratorAccess` is the simplest path for a personal account.

### API returns 401 "Missing Authorization header"

The frontend must attach the Supabase JWT to Blocks API calls. For SPA apps, check that `src/integrations/aws-blocks/client.ts` registers the auth middleware and is imported in the app entry point. For SSR apps, ensure the Authorization header is forwarded in server function fetch calls.

### API returns 401 "Unsupported algorithm"

Supabase must use asymmetric JWT signing (ES256 or RS256). Verify with:
```sh
curl https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
```
Should return a non-empty `keys` array. If empty, enable asymmetric signing in Supabase Dashboard → Authentication → JWT Configuration.

### Supabase RLS errors

- User-scoped operations: ensure the caller's Supabase JWT is forwarded when creating the Supabase client
- Admin operations: ensure the service role key is set in SSM (`/app/synthetic-supabase-app/supabase-service-role-key`)



### SSM parameter not found

If the Lambda logs show "ParameterNotFound", verify secrets are set under the app namespace:
```sh
aws ssm get-parameters-by-path --path /app/synthetic-supabase-app/ --with-decryption
```

### Auth confirmation emails link to localhost

Update **Site URL** in Supabase Dashboard (Authentication → URL Configuration) to your CloudFront distribution URL.

### Supabase key format note

If your project still uses legacy JWT-format keys (`eyJ...`), consider upgrading to the new prefixed format (`sb_publishable_`, `sb_secret_`) in the Supabase Dashboard under Project Settings → API. The new format prevents accidental misuse of the service role key as a Bearer token.
