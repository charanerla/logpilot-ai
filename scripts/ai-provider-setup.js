#!/usr/bin/env node

const readline = require('readline');
const { execSync } = require('child_process');
const fs = require('fs');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('\n[logpilot-ai] Setup: Choose your AI provider.');
console.log('1) AWS Bedrock (default)');
console.log('2) OpenAI');

rl.question('Select AI provider [1/2]: ', (answer) => {
  let provider = 'bedrock';
  if (answer.trim() === '2') provider = 'openai';

  // Always write ai-provider.json to the installed logpilot-ai package directory
  const path = require('path');
  let pkgDir;
  try {
    pkgDir = path.dirname(require.resolve('logpilot-ai/package.json'));
  } catch {
    // fallback if running inside the package itself
    pkgDir = path.dirname(__dirname);
  }
  const aiProviderPath = path.join(pkgDir, 'ai-provider.json');
  try {
    fs.writeFileSync(aiProviderPath, JSON.stringify({ provider }, null, 2));
    console.log(`[logpilot-ai] Saved AI provider selection: ${provider}`);
  } catch (e) {
    console.error('[logpilot-ai] Error writing ai-provider.json:', e.message);
  }
  if (provider === 'openai') {
    console.log('[logpilot-ai] OpenAI selected. The openai dependency is already included. Provide your OpenAI credentials in .env.');
  } else {
    console.log('[logpilot-ai] Using AWS Bedrock (default). The Bedrock dependency is already included. Provide your AWS Bedrock credentials in .env.');
  }
  rl.close();
});
