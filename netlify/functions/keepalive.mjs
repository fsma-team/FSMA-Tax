// Runs once a day so a Free Supabase project is never paused for inactivity.
// (Harmless on Supabase Pro.) Also: cleans expired sessions, empties old Trash, removes Chat photos / files older than 30 days,
// encrypts any personal data still in clear text (v79) and old login waits.
import { db } from '../lib/core.mjs';
import { autoPurge } from '../lib/trash.mjs';
import { cleanupOldFiles } from '../lib/chat.mjs';
import { filesCleanup } from '../lib/work.mjs';
import { sweep } from '../lib/pii.mjs';

export default async function () {
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.error(name, e); } };
  // v79: sessions end after 30 days; the ones with the 60-min idle logout end after 1 day without activity
  await step('sessions', () => db()`delete from sessions where expires_at < now() or (not no_idle and last_seen < now() - interval '1 day')`);
  await step('login waits', () => db()`delete from login_throttle where updated_at < now() - interval '2 days'`);
  // v81: errors are kept 30 days (Settings > Security > Errors)
  await step('errors', () => db()`delete from app_errors where last_at < now() - interval '30 days'`);
  // Trash: remove for good what was deleted more than 100 days ago
  await step('purge', () => autoPurge(true));
  await step('chat files', () => cleanupOldFiles());
  await step('files', () => filesCleanup());
  for (const t of ['persons', 'mc_folders', 'relations']) await step('encrypt ' + t, () => sweep(t, 2000));
  return new Response('ok');
}

export const config = { schedule: '17 13 * * *' };
