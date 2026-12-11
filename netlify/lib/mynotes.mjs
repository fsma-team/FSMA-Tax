// v91: personal Sticky Notes and To-Dos (Keep tabs + Chat app). Every call is limited to the logged-in person.
import { db, s, isoDate, bool, HttpError } from './core.mjs';

const COLORS = ['#fff7c2', '#ffffff', '#d9efff', '#e2f6d8', '#ffe3e0', '#eadcff'];
const color = (v) => (COLORS.includes(v) ? v : COLORS[0]);

export async function notesList(user) {
  return db()`select id::int as id, body, color, pinned, updated_at from my_notes where user_id=${user.id} and deleted_at is null order by pinned desc, updated_at desc limit 200`;
}
export async function noteSave(user, id, body) {
  const sql = db();
  const text = String(body.body ?? '').slice(0, 4000);
  if (id) {
    const upd = { updated_at: new Date() };
    if ('body' in body) upd.body = text;
    if ('color' in body) upd.color = color(body.color);
    if ('pinned' in body) upd.pinned = bool(body.pinned);
    const [r] = await sql`update my_notes set ${sql(upd)} where id=${Number(id)} and user_id=${user.id} and deleted_at is null returning id`;
    if (!r) throw new HttpError(404, 'Not found');
    return { id: Number(r.id) };
  }
  const [r] = await sql`insert into my_notes (user_id, body, color) values (${user.id}, ${text}, ${color(body.color)}) returning id`;
  return { id: Number(r.id) };
}
export async function noteDelete(user, id) {
  await db()`update my_notes set deleted_at=now() where id=${Number(id)} and user_id=${user.id}`;
  return { ok: true };
}

export async function todoAll(user) {
  const sql = db();
  let lists = await sql`select id::int as id, name, color from my_todo_lists where user_id=${user.id} and deleted_at is null order by pos, id`;
  if (!lists.length) {
    for (const [i, [n, c]] of [['Công việc', '#1b6a9c'], ['Cá nhân', '#2f9e57']].entries()) await sql`insert into my_todo_lists (user_id, name, color, pos) values (${user.id}, ${n}, ${c}, ${i})`;
    lists = await sql`select id::int as id, name, color from my_todo_lists where user_id=${user.id} and deleted_at is null order by pos, id`;
  }
  const items = await sql`select id::int as id, list_id::int as list_id, text, due::text as due, flagged, done, done_at from my_todos
    where user_id=${user.id} and deleted_at is null and (not done or done_at > now() - interval '30 days') order by done, due nulls last, id`;
  return { lists, items };
}
export async function todoSave(user, id, body) {
  const sql = db();
  if (id) {
    const upd = {};
    if ('text' in body) { const t = s(body.text, 500); if (!t) throw new HttpError(400, 'Empty'); upd.text = t; }
    if ('due' in body) upd.due = body.due ? isoDate(body.due) : null;
    if ('flagged' in body) upd.flagged = bool(body.flagged);
    if ('list_id' in body) upd.list_id = body.list_id ? Number(body.list_id) : null;
    if ('done' in body) { upd.done = bool(body.done); upd.done_at = upd.done ? new Date() : null; }
    if (!Object.keys(upd).length) return { ok: true };
    const [r] = await sql`update my_todos set ${sql(upd)} where id=${Number(id)} and user_id=${user.id} and deleted_at is null returning id`;
    if (!r) throw new HttpError(404, 'Not found');
    return { id: Number(r.id) };
  }
  const t = s(body.text, 500); if (!t) throw new HttpError(400, 'Nhập việc cần làm');
  let lid = body.list_id ? Number(body.list_id) : null;
  if (lid) { const [l] = await sql`select id from my_todo_lists where id=${lid} and user_id=${user.id} and deleted_at is null`; if (!l) lid = null; }
  const [r] = await sql`insert into my_todos (user_id, list_id, text, due, flagged) values (${user.id}, ${lid}, ${t}, ${body.due ? isoDate(body.due) : null}, ${bool(body.flagged)}) returning id`;
  return { id: Number(r.id) };
}
export async function todoDelete(user, id) {
  await db()`update my_todos set deleted_at=now() where id=${Number(id)} and user_id=${user.id}`;
  return { ok: true };
}
export async function listSave(user, id, body) {
  const sql = db(); const name = s(body.name, 40);
  if (id) { if (!name) throw new HttpError(400, 'Empty'); await sql`update my_todo_lists set name=${name} where id=${Number(id)} and user_id=${user.id}`; return { id: Number(id) }; }
  if (!name) throw new HttpError(400, 'Nhập tên danh sách');
  const [r] = await sql`insert into my_todo_lists (user_id, name, color, pos) values (${user.id}, ${name}, ${/^#[0-9a-f]{6}$/i.test(body.color || '') ? body.color : '#1b6a9c'}, 99) returning id`;
  return { id: Number(r.id) };
}
export async function listDelete(user, id) {
  const sql = db();
  await sql`update my_todos set deleted_at=now() where list_id=${Number(id)} and user_id=${user.id}`;
  await sql`update my_todo_lists set deleted_at=now() where id=${Number(id)} and user_id=${user.id}`;
  return { ok: true };
}
