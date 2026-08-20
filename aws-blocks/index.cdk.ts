import * as cdk from 'aws-cdk-lib';
import { BlocksStack, Hosting } from '@aws-blocks/blocks/cdk';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const app = new cdk.App();
  cdk.Tags.of(app).add('aws-mcp:deploy:sop', 'migrate-supabase-spa-to-blocks');

  const blocksStack = await BlocksStack.create(app, 'synthetic-supabase-app-stack', {
    backendHandlerPath: join(__dirname, 'index.handler.ts'),
    backendCDKPath: join(__dirname, 'index.ts'),
  });

  new Hosting(blocksStack, 'Hosting', {
    root: join(__dirname, '..'),
    buildCommand: 'pnpm run build',
    buildOutputDir: 'dist',
    framework: 'spa',
    api: blocksStack,
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
