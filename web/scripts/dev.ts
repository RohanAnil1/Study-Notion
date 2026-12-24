/**
 * Starts the app on your computer, trusting the same certificates Windows or macOS does.
 * Antivirus programs that scan secure connections sign them with their own certificate. Your system trusts it, but Node
 * alone doesn't, so calls to Groq or Gemini would fail. Certificates are still checked, and the live site isn't affected.
 */
import { spawn } from 'node:child_process';

const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE_USE_SYSTEM_CA: '1' }, // read when Node starts, so it can't go in .env.local
});
next.on('exit', (code) => process.exit(code ?? 0));
