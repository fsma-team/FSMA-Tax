// v84: Home extras - Khen (kudos) on the leaderboard, office poll, weekly goals, daily quiz.
import { db, s, HttpError } from './core.mjs';
import { getLeaders, LEADER_CATS } from './home.mjs';

const todayLA = (sql) => sql`(now() at time zone 'America/Los_Angeles')::date`;
const GOALS_DEF = { renew: 40, medicare: 20, followup: 50, reward: '' };
const initials = (n) => String(n || '?').trim().charAt(0).toUpperCase();

async function goals(sql) {
  const [r] = await sql`select value from app_state where key = 'home_goals'`;
  try { return { ...GOALS_DEF, ...(r ? JSON.parse(r.value) : {}) }; } catch { return { ...GOALS_DEF }; }
}

// everything the Home page needs besides the schedule (one call)
// v84.1: one part at a time, each with a time limit, so a slow part never holds the whole Home page; times go to the Netlify log ("fun ... ms")
const limit = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} > ${ms / 1000}s`)), ms))]);
async function part(log, what, fn, ms = 6000) {
  const t0 = Date.now();
  try { return await limit(fn(), ms, what); } catch (e) { console.warn(`fun ${what} failed: ${e.message}`); log.push(`${what}: ${e.message}`); return null; } finally { log.t.push(`${what} ${Date.now() - t0}ms`); }
}
export async function getFun(user) {
  const sql = db();
  const log = []; log.t = [];
  const L = await part(log, 'leaders', () => getLeaders());
  const periodOf = (cat) => (LEADER_CATS.find((c) => c.key === cat)?.period === 'week' ? L.week.from : L.month.slice(0, 7));
  const kudos = L ? (await part(log, 'kudos', () => sql`select cat, period, to_uid, count(*)::int as n, bool_or(from_uid = ${user.id}) as mine from home_kudos
        where (period = ${L.week.from} or period = ${L.month.slice(0, 7)}) group by 1, 2, 3`)) || [] : [];
  const poll = (await part(log, 'poll', () => sql`select id, question, options, closes from home_polls order by id desc limit 1`))?.[0];
  let pollOut = null;
  if (poll) {
    const votes = (await part(log, 'votes', () => sql`select v.opt, v.user_id, u.display_name from home_poll_votes v left join users u on u.id = v.user_id where v.poll_id = ${poll.id} order by v.created_at`)) || [];
    pollOut = { id: poll.id, q: poll.question, closes: poll.closes || '', options: poll.options.map((o, i) => ({ t: o,
      who: votes.filter((v) => v.opt === i).map((v) => ({ uid: v.user_id, i: initials(v.display_name), name: v.display_name || '' })) })),
      mine: votes.find((v) => v.user_id === user.id)?.opt ?? null };
  }
  const g = (await part(log, 'goals', () => goals(sql))) || { ...GOALS_DEF };
  const quiz = await part(log, 'quiz', () => quizToday(sql, user));
  const kud = {};
  if (L) for (const c of L.cats) for (const row of c.rows) { const x = kudos.find((r) => r.cat === c.key && r.period === periodOf(c.key) && String(r.to_uid) === String(row.uid)); if (x) kud[`${c.key}|${row.uid}`] = { n: x.n, mine: x.mine }; }
  const year = await part(log, 'year', () => yearStats(sql));
  const hero = await part(log, 'hero', () => heroInfo(sql));
  const board = await part(log, 'board', () => boardNotes(sql, user));
  console.log(`fun ${log.t.join(' · ')}`);
  return { leaders: L, kudos: kud, poll: pollOut, goals: { ...g, totals: L?.totals || {} }, quiz, year, hero, board, problems: log };
}

export async function toggleKudo(user, b) {
  const sql = db();
  const cat = String(b.cat || ''); const to = Number(b.uid);
  const def = LEADER_CATS.find((c) => c.key === cat); if (!def || !to) throw new HttpError(400, 'Bad request');
  if (to === user.id) throw new HttpError(400, 'Không tự khen mình được nha');
  const L = await getLeaders();
  const period = def.period === 'week' ? L.week.from : L.month.slice(0, 7);
  const del = await sql`delete from home_kudos where cat=${cat} and period=${period} and to_uid=${to} and from_uid=${user.id} returning 1`;
  if (!del.length) await sql`insert into home_kudos (cat, period, to_uid, from_uid) values (${cat}, ${period}, ${to}, ${user.id}) on conflict do nothing`;
  const [{ n }] = await sql`select count(*)::int as n from home_kudos where cat=${cat} and period=${period} and to_uid=${to}`;
  return { n, mine: !del.length };
}

export async function votePoll(user, b) {
  const sql = db();
  const [p] = await sql`select id, options from home_polls order by id desc limit 1`;
  if (!p || Number(b.poll) !== Number(p.id)) throw new HttpError(409, 'Câu hỏi đã đổi, tải lại trang nha');
  const opt = Number(b.opt);
  if (!(opt >= 0 && opt < p.options.length)) throw new HttpError(400, 'Bad request');
  const [cur] = await sql`select opt from home_poll_votes where poll_id=${p.id} and user_id=${user.id}`;
  if (cur && cur.opt === opt) await sql`delete from home_poll_votes where poll_id=${p.id} and user_id=${user.id}`;   // click again = take back
  else await sql`insert into home_poll_votes (poll_id, user_id, opt) values (${p.id}, ${user.id}, ${opt}) on conflict (poll_id, user_id) do update set opt = excluded.opt, created_at = now()`;
  return { ok: true };
}

export async function newPoll(user, b) {
  const q = s(b.question, 120); const closes = s(b.closes, 40);
  const options = (Array.isArray(b.options) ? b.options : []).map((o) => s(o, 40)).filter(Boolean).slice(0, 6);
  if (!q || options.length < 2) throw new HttpError(400, 'Cần câu hỏi và ít nhất 2 lựa chọn');
  const [r] = await db()`insert into home_polls (question, options, closes, created_by) values (${q}, ${db().json(options)}, ${closes || null}, ${user.id}) returning id`;
  return { id: r.id };
}

export async function saveGoals(user, b) {
  const n = (v, d) => { const x = Math.round(Number(v)); return x > 0 && x < 100000 ? x : d; };
  const g = { renew: n(b.renew, GOALS_DEF.renew), medicare: n(b.medicare, GOALS_DEF.medicare), followup: n(b.followup, GOALS_DEF.followup), reward: s(b.reward, 120) || '' };
  await db()`insert into app_state (key, value, updated_by) values ('home_goals', ${JSON.stringify(g)}, ${user.display_name})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
  return g;
}

// ---------- quiz: one question a day for the whole office (same question for everyone) ----------
async function pickToday(sql) {
  const [{ d, k }] = await sql`select ${todayLA(sql)}::text as d, (${todayLA(sql)} - date '2026-01-01')::int as k`;
  const qs = await sql`select id from quiz_questions where active order by sort, id`;
  if (!qs.length) return { day: d, id: null };
  return { day: d, id: qs[((k % qs.length) + qs.length) % qs.length].id };
}

async function quizToday(sql, user) {
  const { day, id } = await pickToday(sql);
  if (!id) return null;
  const [q] = await sql`select id, q, opts, ans, expl from quiz_questions where id = ${id}`;
  const [mine] = await sql`select pick, correct from quiz_answers where user_id = ${user.id} and day = ${day}::date`;
  const [st] = await sql`select count(*)::int as n, count(*) filter (where correct)::int as ok from quiz_answers where day = ${day}::date and qid = ${id}`;
  const top = await sql`select a.user_id, u.display_name as name, count(*) filter (where a.correct)::int as ok from quiz_answers a join users u on u.id = a.user_id
      where a.day >= date_trunc('month', ${day}::date) and a.day <= ${day}::date group by 1, 2 having count(*) filter (where a.correct) > 0 order by 3 desc, 2 limit 3`;
  const out = { id: q.id, day, q: q.q, opts: q.opts, stats: st, top, month: Number(day.slice(5, 7)) };
  if (mine) Object.assign(out, { pick: mine.pick, ans: q.ans, expl: q.expl, correct: mine.correct });
  return out;
}

export async function answerQuiz(user, b) {
  const sql = db();
  const { day, id } = await pickToday(sql);
  if (!id || Number(b.qid) !== Number(id)) throw new HttpError(409, 'Câu đố hôm nay đã đổi, tải lại trang nha');
  const [q] = await sql`select ans, opts from quiz_questions where id = ${id}`;
  const pick = Number(b.pick); if (!(pick >= 0 && pick < q.opts.length)) throw new HttpError(400, 'Bad request');
  await sql`insert into quiz_answers (user_id, day, qid, pick, correct) values (${user.id}, ${day}::date, ${id}, ${pick}, ${pick === q.ans}) on conflict (user_id, day) do nothing`;   // first answer counts
  return quizToday(sql, user);
}

// ---------- v85: personal look (menu color + Home buddy), saved per person in app_state 'prefs:<user id>' ----------
const THEMES = ['pill', 'blue', 'mint', 'rose', 'sand'];
const PCTS = ['classic', 'modern', 'genz', 'boba', 'city'];   // v91: Chat look (same in the app, the web chat and the phone)
const BUDDY_KEYS = ['cat', 'pig', 'penguin', 'monkey', 'dog', 'buffalo', 'eagle', 'mush'];   // v87: + Bé Nấm (was missing)
export async function getPrefs(uid) {
  const [r] = await db()`select value from app_state where key = ${'prefs:' + uid}`;
  let p = {}; try { p = r ? JSON.parse(r.value) : {}; } catch { p = {}; }
  return { theme: THEMES.includes(p.theme) ? p.theme : 'pill', buddy: BUDDY_KEYS.includes(p.buddy) ? p.buddy : 'cat', pct: PCTS.includes(p.pct) ? p.pct : 'classic' };
}
export async function savePrefs(user, b) {
  const cur = await getPrefs(user.id);
  if (b.theme !== undefined) { if (!THEMES.includes(b.theme)) throw new HttpError(400, 'Bad request'); cur.theme = b.theme; }
  if (b.buddy !== undefined) { if (!BUDDY_KEYS.includes(b.buddy)) throw new HttpError(400, 'Bad request'); cur.buddy = b.buddy; }
  if (b.pct !== undefined) { if (!PCTS.includes(b.pct)) throw new HttpError(400, 'Bad request'); cur.pct = b.pct; }
  await db()`insert into app_state (key, value, updated_by) values (${'prefs:' + user.id}, ${JSON.stringify(cur)}, ${user.display_name})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
  return cur;
}

// ---------- v87: "Năm nay" (from 10/15, same day last year to compare), Back Office Hero, Bảng dán giấy ----------
const LAZ = 'America/Los_Angeles';
const addY = (iso, n) => `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;
const minD = (a, b) => (a < b ? a : b);
// the season starts 10/15: Nov 2026 -> 2026, Mar 2027 -> 2026
export function seasonYear(today) { return today.slice(5) >= '10-15' ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1; }
async function yearStats(sql) {
  const [{ t }] = await sql`select (now() at time zone ${LAZ})::date::text as t`;
  const Y = seasonYear(t);
  const ty = addY(t, -1);   // same day last year (02/29 -> 03/01 is close enough)
  const renew = async (y, upto) => {
    const from = `${y}-10-15`; const to = minD(upto, `${y + 1}-01-31`);
    if (to < from) return 0;
    const [r] = await sql`select count(distinct client_id)::int as n from policies where deleted_at is null and kind = 'OBM' and effective_date = ${`${y + 1}-01-01`}::date
      and (created_at at time zone ${LAZ})::date between ${from}::date and ${to}::date`;
    return r.n;
  };
  const medicare = async (y, upto) => {
    const from = `${y}-10-15`; const to = minD(upto, `${y}-12-07`);
    if (to < from) return 0;
    const [r] = await sql`select count(*)::int as n from mc_apps where deleted_at is null and app_date between ${from}::date and ${to}::date`;
    return r.n;
  };
  const [r1, r0, m1, m0] = await Promise.all([renew(Y, t), renew(Y - 1, ty), medicare(Y, t), medicare(Y - 1, ty)]);
  return { from: `${Y}-10-15`, renew: { n: r1, last: r0 }, medicare: { n: m1, last: m0 } };
}

async function heroInfo(sql) {
  const [u] = await sql`select id, display_name from users where active and role = 'backoffice' order by id limit 1`;
  const [d] = await sql`select (now() at time zone ${LAZ})::date::text as t, date_trunc('week', now() at time zone ${LAZ})::date::text as wk,
      date_trunc('month', now() at time zone ${LAZ})::date::text as mo`;
  const Y = seasonYear(d.t); const from = `${Y}-10-15`; const to = `${Y + 1}-04-15`;
  const done = (a) => sql`(done_at at time zone ${LAZ})::date >= ${a}::date`;
  const [c] = await sql`select count(*) filter (where done and ${done(d.wk)})::int as week,
      count(*) filter (where done and ${done(d.mo)})::int as month,
      count(*) filter (where done and (done_at at time zone ${LAZ})::date between ${from}::date and ${to}::date)::int as season,
      count(*) filter (where (created_at at time zone ${LAZ})::date between ${from}::date and ${to}::date)::int as asked
    from delegate where deleted_at is null`;
  const kudos = await sql`select id, body, from_uid, from_name, created_at from hero_kudos where deleted_at is null order by created_at desc limit 3`;
  const [{ n }] = await sql`select count(*)::int as n from hero_kudos where deleted_at is null`;
  return { name: u?.display_name || 'Trang', uid: u?.id || null, month_no: Number(d.mo.slice(5, 7)), ...c, kudos, kudos_n: n };
}
export async function heroKudos() {
  return db()`select id, body, from_uid, from_name, created_at from hero_kudos where deleted_at is null order by created_at desc limit 500`;
}
export async function addHeroKudo(user, b) {
  const body = s(b.body, 200);
  if (!body) throw new HttpError(400, 'Viết lời khen trước nha');
  const sql = db();
  const [r] = await sql`insert into hero_kudos (body, from_uid, from_name) values (${body}, ${user.id}, ${user.display_name}) returning id`;
  return { id: r.id, hero: await heroInfo(sql) };
}
export async function deleteHeroKudo(user, id) {
  const sql = db();
  const [r] = await sql`select from_uid from hero_kudos where id=${id} and deleted_at is null`;
  if (!r) throw new HttpError(404, 'Not found');
  if (user.role !== 'admin' && String(r.from_uid) !== String(user.id)) throw new HttpError(403, 'Chỉ xóa được lời khen của mình');
  await sql`update hero_kudos set deleted_at = now() where id=${id}`;
  return { ok: true, hero: await heroInfo(sql) };
}

// sticky notes: the last 3 days, newest first
async function boardNotes(sql, user) {
  return sql`select n.id, n.body, n.color, n.created_by_id, n.created_by, n.created_at,
      (select count(*)::int from home_note_likes l where l.note_id = n.id) as likes,
      exists (select 1 from home_note_likes l where l.note_id = n.id and l.user_id = ${user.id}) as liked
    from home_notes n where n.deleted_at is null and n.created_at > now() - interval '3 days' order by n.created_at desc limit 60`;
}
export async function addBoardNote(user, b) {
  const body = s(b.body, 300); const color = Math.max(0, Math.min(4, Math.round(Number(b.color)) || 0));
  if (!body) throw new HttpError(400, 'Viết gì đó trước khi dán nha');
  const sql = db();
  await sql`insert into home_notes (body, color, created_by_id, created_by) values (${body}, ${color}, ${user.id}, ${user.display_name})`;
  return { board: await boardNotes(sql, user) };
}
export async function deleteBoardNote(user, id) {
  const sql = db();
  const [r] = await sql`select created_by_id from home_notes where id=${id} and deleted_at is null`;
  if (!r) throw new HttpError(404, 'Not found');
  if (user.role !== 'admin' && String(r.created_by_id) !== String(user.id)) throw new HttpError(403, 'Chỉ gỡ được giấy của mình');
  await sql`update home_notes set deleted_at = now() where id=${id}`;
  return { board: await boardNotes(sql, user) };
}
export async function likeBoardNote(user, id) {
  const sql = db();
  const del = await sql`delete from home_note_likes where note_id=${id} and user_id=${user.id} returning 1`;
  if (!del.length) await sql`insert into home_note_likes (note_id, user_id) select ${id}, ${user.id} where exists (select 1 from home_notes where id=${id} and deleted_at is null) on conflict do nothing`;
  const [r] = await sql`select count(*)::int as n from home_note_likes where note_id=${id}`;
  return { likes: r.n, liked: !del.length };
}
