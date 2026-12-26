// An error nobody caught (audit BE-15): what the server was doing can't be trusted any more, so it's logged, staff hear
// about it, and the process stops. Docker starts it again.
import { alert } from './securityAlerts.js';
import { redact } from '../utils/logRedaction.js';

const GIVE_UP_MS = 8000;   // however slow the mail server is

export function watchForCrashes() {
  let stopping = false;
  process.on('uncaughtException', (err) => {
    console.error(`Uncaught exception: ${redact(err?.stack || err)}`);
    if (stopping) return;
    stopping = true;
    setTimeout(() => process.exit(1), GIVE_UP_MS);
    alert('The server stopped after an unexpected error', [redact(err?.message || err).slice(0, 500), 'It should start again by itself. The details are in the server log.'])
      .finally(() => process.exit(1));
  });
}
