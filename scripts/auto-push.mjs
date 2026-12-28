import { execSync } from 'node:child_process';

const INTERVAL_MS = 60_000;
const isWatchMode = process.argv.includes('--watch');

function getTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  );
}

function run(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function runPushOnce() {
  try {
    const status = run('git status --porcelain');
    if (!status) {
      console.log(`[${getTimestamp()}] Koi naya change nahi mila, skip kiya.`);
      return;
    }

    console.log(`[${getTimestamp()}] Changes mile, push ho raha hai`);
    execSync('git add -A', { stdio: 'inherit' });

    // Extra safety: never commit if nothing ended up staged
    try {
      execSync('git diff --cached --quiet', { stdio: 'ignore' });
      console.log(`[${getTimestamp()}] Stage mein koi change nahi hai, commit skip kiya.`);
      return;
    } catch {
      // Non-zero exit means there are staged changes — proceed to commit
    }

    const message = `Auto update: ${getTimestamp()}`;
    execSync(`git commit -m "${message}"`, { stdio: 'inherit' });
    execSync('git push', { stdio: 'inherit' });
    console.log(`[${getTimestamp()}] Push ho gaya`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[${getTimestamp()}] Push error:`, msg);
    if (msg.includes('No configured push destination') || msg.includes('does not appear to be a git repository')) {
      console.error(
        'Remote set karein: git remote add origin https://github.com/hardikbhatiya697-dotcom/leak-proof-engineering.git'
      );
    }
  }
}

runPushOnce();

if (isWatchMode) {
  console.log('Auto watch-push chalu hai (har 60 second mein check hoga). Rokne ke liye Ctrl+C dabayein.');
  setInterval(runPushOnce, INTERVAL_MS);
}
