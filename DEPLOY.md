# Deploy to AWS

This branch uses [AWS Blocks Hosting](https://docs.aws.amazon.com/blocks/) to deploy your app. The `aws-blocks/` directory contains the infrastructure definition. Follow these steps to deploy it to your AWS account.

## 1. Prerequisites

Verify the following tools are installed:

- **Node.js** >= 22 (`node --version`)
- **AWS CLI** >= 2.32.0 (`aws --version`)
- **AWS CDK CLI** (`npx cdk --version`, or install globally: `npm install -g aws-cdk`)

If any are missing, install them before proceeding.

## 2. AWS Authentication

Log in with your AWS Builder ID:

```sh
aws login --profile aws-migrate --region us-east-1
```

This opens a browser window. Sign in with your Builder ID (the same one you used with the AWS web migration tool), then select your AWS account and role when prompted.

> Note: This command opens your browser for authentication. Complete the sign-in, then return here.

After signing in, verify:

```sh
aws sts get-caller-identity --profile aws-migrate
```

Expected output: your AWS account ID, IAM identity, and ARN.

Set the profile as default for this session:

```sh
export AWS_PROFILE=aws-migrate
```

### If `aws login` fails (no AWS account or IAM Identity Center not configured)

Builder ID and an AWS account are separate things. To use `aws login`, you need:
1. An AWS account — [create one here](https://portal.aws.amazon.com/billing/signup) if you don't have one
2. IAM Identity Center enabled on that account — [enable it here](https://console.aws.amazon.com/singlesignon)
3. Your Builder ID enrolled as a user in IAM Identity Center

If you prefer to use IAM access keys instead:

```sh
aws configure --profile aws-migrate
```

Enter your Access Key ID, Secret Access Key, and region (default: us-east-1) when prompted.

## 3. Bootstrap CDK (first-time only)

If this is your first CDK deployment to this account/region, install dependencies and bootstrap from the project root:

```sh
pnpm install
npx cdk bootstrap
```

If you see "Environment aws://ACCOUNT/REGION is already bootstrapped", skip this step.

## 4. Set configuration and secrets

The backend reads Supabase credentials from AWS SSM Parameter Store at runtime. Set them before deploying:

```sh
# Required — Supabase project URL and publishable key
aws ssm put-parameter --name /app/supabase-url --type String --value '<your-project-url>' --overwrite
aws ssm put-parameter --name /app/supabase-publishable-key --type String --value '<your-publishable-key>' --overwrite

# Supabase secret key (only if the app uses admin/webhook operations)
aws ssm put-parameter --name /app/supabase-secret-key --type SecureString --value '<your-secret-key>' --overwrite

# Legacy key names — use these instead if your aws-blocks/index.ts references them:
# aws ssm put-parameter --name /app/supabase-anon-key --type String --value '<your-anon-key>' --overwrite
# aws ssm put-parameter --name /app/supabase-service-role-key --type SecureString --value '<your-service-role-key>' --overwrite

# Any additional secrets (Stripe, API keys, etc.) — check aws-blocks/index.ts for AppSetting({ secret: true })
# aws ssm put-parameter --name /app/<setting-name> --type SecureString --value '<value>' --overwrite
```

### Where to find your Supabase credentials

**Option A — CLI:**

```sh
npx -y supabase login
npx -y supabase projects api-keys --project-ref <your-project-ref>
```

The project ref is the subdomain of your Supabase URL (e.g. `abcdefgh` from `https://abcdefgh.supabase.co`).

**Option B — Dashboard:**

Supabase Dashboard → Settings → API:
- **Project URL**: e.g. `https://<ref>.supabase.co`
- **Publishable key**: starts with `sb_publishable_` (low privilege, respects RLS)
- **Secret key**: starts with `sb_secret_` (elevated, bypasses RLS)

> **Legacy keys**: If your project still shows JWT-format keys (`eyJ...`), use those — they work the same way but lack the prefix safety. Consider upgrading in the Supabase Dashboard.

## 5. Verify frontend environment variables

The frontend reads Supabase config via `import.meta.env.VITE_*` at **build time** (Vite bakes them into the JS bundle). The `.env` file should already contain real values — verify they are correct:

```sh
cat .env | grep VITE_SUPABASE
```

Expected: `VITE_SUPABASE_URL` set to your project URL, and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY` in legacy projects) set to your key. If any value is missing or contains a placeholder like `YOUR_PROJECT`, update it before deploying — otherwise the app will crash at runtime.

> **Where to find these**: Supabase Dashboard → Settings → API → Project URL and publishable key.

## 6. Deploy

From the project root:

```sh
pnpm install

# Interactive — prompts for approval on IAM changes:
npx cdk deploy --all --require-approval broadening --progress events

# Unattended (CI or an agent) — the approval prompt hangs without a TTY:
npx cdk deploy --all --require-approval never --progress events
```

`cdk deploy` builds the frontend, provisions the backend (Lambda API + SSM secrets), and uploads the built site to S3 + CloudFront. Do **not** run `aws s3 sync` afterwards — it bypasses the CloudFront path rewrite and overwrites the app's runtime config.

## 7. Verify

CDK prints the CloudFront URL when the deploy completes. Open it in a browser — the app should load.

### Post-deployment checklist

1. **Update Supabase Site URL**: Go to Supabase Dashboard → Authentication → URL Configuration → set **Site URL** to your CloudFront distribution URL. This ensures confirmation/reset emails redirect to the correct domain.

2. **Update webhook URLs**: If the app has webhook handlers (e.g., Stripe), update the webhook endpoint URL in the provider's dashboard to point at the new path: `https://<cloudfront-domain>/webhooks/<provider>`.

3. **Enable Bedrock model access** (if AI features): AWS Console → Bedrock → Model access → enable the model(s) used by the app.

4. **Test auth flow**: Sign in through the app and verify protected API endpoints work (the Supabase JWT is forwarded to the Blocks backend for verification).

5. **Test edge function equivalents**: Verify each migrated function works by triggering it through the UI.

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

## Troubleshooting

### `aws login` fails or credentials expired

Re-authenticate: `aws login --profile aws-migrate --region us-east-1`. Ensure AWS CLI >= 2.32.0 (`aws --version`). No IAM Identity Center? Use the `aws configure` access-key fallback in section 2.

### CDK bootstrap error

- "Access Denied": your IAM identity needs CloudFormation, S3, and IAM permissions — use an admin role for first-time setup.
- "already bootstrapped": safe to skip.

### Deploy fails part-way

CDK rolls back automatically. Read the error from the CloudFormation events output, fix it, and re-run `npx cdk deploy --all` — it is idempotent.

### "No stacks found" or wrong stack

Run `npx cdk ls` from the project root to list the stacks defined in `aws-blocks/index.cdk.ts`, then deploy with `npx cdk deploy --all`.

### Permission errors during deploy

Your identity needs CloudFormation, S3, CloudFront, Lambda, IAM, and SSM permissions. `AdministratorAccess` is the simplest path for a personal account.

### API returns 401 "Missing Authorization header"

The frontend must attach the Supabase JWT to Blocks API calls. Check that `src/integrations/aws-blocks/client.ts` registers the auth middleware and is imported in the app entry point.

### API returns 401 "Unsupported algorithm"

Supabase must use asymmetric JWT signing (ES256 or RS256). Verify with:
```sh
curl https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
```
Should return a non-empty `keys` array. If empty, enable asymmetric signing in Supabase Dashboard → Authentication → JWT Configuration.

### SSM parameter not found

If the Lambda logs show "ParameterNotFound", verify secrets are set:
```sh
aws ssm get-parameters-by-path --path /app/ --with-decryption
```

### Supabase RLS errors

- User-scoped operations: ensure the Supabase JWT is forwarded via `getUserSupabaseClient(context)`
- Admin operations: ensure the secret key is set in SSM (`supabase-secret-key` or `supabase-service-role-key` — check `aws-blocks/index.ts`)

### Auth confirmation emails link to localhost

Update **Site URL** in Supabase Dashboard (Authentication → URL Configuration) to your CloudFront distribution URL.

### Supabase key format note

If your project still uses legacy JWT-format keys (`eyJ...`), consider upgrading to the new prefixed format (`sb_publishable_`, `sb_secret_`) in the Supabase Dashboard under Project Settings → API. The new format prevents accidental misuse of the service role key as a Bearer token.
