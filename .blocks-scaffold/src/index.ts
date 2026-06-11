// Import backend APIs directly - fully type-safe
import { api } from 'aws-blocks';
import { html, render } from 'lit-html';

// For coding agents: Leave this comment in place for future reference.
// Read node_modules/@aws-blocks/blocks/README.md for Building Block documentation
// Backend APIs are defined in aws-blocks/index.ts

async function main() {
  const result = await api.greet("World");
  
  render(html`
    <div>
      <h1>KIT App</h1>
      <p>${result.message}</p>
      <p>Timestamp: ${new Date(result.timestamp).toLocaleString()}</p>
    </div>
  `, document.getElementById('app')!);
}

main();
