/** Starts the app for browser tests: its own database and build folder, and the stand-in services. */
import { spawn } from 'node:child_process';

process.loadEnvFile('tests/browser.env');
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3100'], { stdio: 'inherit' });
next.on('exit', (code) => process.exit(code ?? 0));
