// Momento's server tests: `npm test`, or on GitHub scripts/run-tests.sh (the same thing). Each script runs on a throwaway
// in-memory database (mongodb-memory-server) with stand-ins for AWS, and is tried once more if it fails, since a few checks
// count requests against time-based limits. Any that fails twice fails the run. One or more by name: npm test -- testPaging
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TESTS = ['testUploadChecks', 'testViewPicture', 'testPaging', 'testUploadConsent', 'testAdminTotp', 'testDirectUploads', 'testStaffCodes', 'testRestoreBackup', 'testGoogleApp',
  'testNearbyZone', 'testPlaces', 'testEmailChange', 'testPublicPlace', 'testContestSafety', 'testPasswordRules', 'testAtOnce', 'testServerLimits'];
const server = fileURLToPath(new URL('..', import.meta.url)), wanted = process.argv.slice(2), list = wanted.length ? wanted : TESTS;
const missing = list.filter((t) => !existsSync(`${server}/scripts/${t}.js`));
if (missing.length) { console.error(`No such test: ${missing.join(', ')}`); process.exit(2); }

const run = (t) => spawnSync(process.execPath, [`scripts/${t}.js`], { cwd: server, stdio: 'inherit' }).status === 0;
const failed = [];
for (const t of list) {
  console.log(`::group::${t}`);
  let ok = run(t);
  if (!ok) { console.log(`${t} failed; trying once more`); ok = run(t); }
  console.log(`::endgroup::\n${ok ? 'PASS' : 'FAIL'} ${t}`);
  if (!ok) failed.push(t);
}
console.log(failed.length ? `\nFailed: ${failed.join(' ')}` : `\nAll ${list.length} server test scripts passed.`);
process.exit(failed.length ? 1 : 0);
