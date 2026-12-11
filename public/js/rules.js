// v79: business rules in ONE place (Settings > Rules). Used by the server (netlify/lib) and by the pages.
// The values below are the usual ones; Settings > Rules saves the changes (app_state 'rules').
export const DEFAULT_RULES = {
  no_comm_agents: ['Daniel'],                       // own applications: no agent commission (Medicare + Life & IRA)
  free_notary: ['Daniel'],                          // trust notary who costs nothing
  trust_price: { Single: 800, Joint: 900, Separate: 900 },   // Trust fee when none is typed (estimate)
  atty_fee: { Single: 350, Joint: 450, Separate: 450 },      // attorney fee per trust
  atty_fee_old: { until: '2023-11-01', Single: 350, Joint: 400, Separate: 400 },   // trusts dated up to this day
  notary_fee: { Single: 100, Joint: 150, Separate: 100 },
  life_months: 12,                                  // Life income = monthly premium x this
  ira_pct: [{ carrier: 'American National', pct: 3.5 }, { carrier: 'NL, LSW, National Life', pct: 7 }],   // IRA income = premium x % (first carrier that matches)
  life_share_pct: 25,                               // agent's part of Life income
  ira_share: [{ min: 10000, amt: 150 }, { min: 5000, amt: 75 }, { min: 0, amt: 30 }],   // agent's part of an IRA, by premium
  agent_deals: [                                    // special deals (they win over the two lines above)
    { agent: 'Hailey', years: '2025', life_pct: 100, ira_pct: 100 },
    { agent: 'Hailey', years: '2027+', life_pct: 40, ira_pct: 50 },
  ],
  mc_paid_before: '2026-05-01',                     // Medicare lines with Eff (or App) date before this = paid
  la_paid_before: '2026-09-01',                     // Life & IRA policies dated before this = paid
  aliases: [{ from: 'Hai', to: 'Hari' }],           // short names in tables (first word of the name)
};

const fold = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
const reEsc = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const num = (v, d) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? d : Number(v));
const isoOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

// saved JSON + the usual values for anything missing or broken
export function mergeRules(saved) {
  const d = DEFAULT_RULES; const x = saved && typeof saved === 'object' ? saved : {};
  const names = (v, dv) => (Array.isArray(v) ? v.map((n) => String(n || '').trim()).filter(Boolean).slice(0, 30) : dv);
  const kinds = (v, dv) => ({ Single: num(v?.Single, dv.Single), Joint: num(v?.Joint, dv.Joint), Separate: num(v?.Separate, dv.Separate) });
  return {
    no_comm_agents: names(x.no_comm_agents, d.no_comm_agents),
    free_notary: names(x.free_notary, d.free_notary),
    trust_price: kinds(x.trust_price, d.trust_price),
    atty_fee: kinds(x.atty_fee, d.atty_fee),
    atty_fee_old: { until: isoOk(x.atty_fee_old?.until) ? x.atty_fee_old.until : (x.atty_fee_old && x.atty_fee_old.until === '' ? '' : d.atty_fee_old.until), ...kinds(x.atty_fee_old, d.atty_fee_old) },
    notary_fee: kinds(x.notary_fee, d.notary_fee),
    life_months: num(x.life_months, d.life_months),
    ira_pct: Array.isArray(x.ira_pct) ? x.ira_pct.filter((r) => r && String(r.carrier || '').trim()).map((r) => ({ carrier: String(r.carrier).trim(), pct: num(r.pct, 0) })).slice(0, 20) : d.ira_pct,
    life_share_pct: num(x.life_share_pct, d.life_share_pct),
    ira_share: Array.isArray(x.ira_share) ? x.ira_share.map((r) => ({ min: num(r?.min, 0), amt: num(r?.amt, 0) })).sort((a, b) => b.min - a.min).slice(0, 10) : d.ira_share,
    agent_deals: Array.isArray(x.agent_deals) ? x.agent_deals.filter((r) => r && String(r.agent || '').trim()).map((r) => ({ agent: String(r.agent).trim(), years: String(r.years || '').trim(), life_pct: num(r.life_pct, null), ira_pct: num(r.ira_pct, null) })).slice(0, 20) : d.agent_deals,
    mc_paid_before: x.mc_paid_before === '' ? '' : isoOk(x.mc_paid_before) ? x.mc_paid_before : d.mc_paid_before,
    la_paid_before: x.la_paid_before === '' ? '' : isoOk(x.la_paid_before) ? x.la_paid_before : d.la_paid_before,
    aliases: Array.isArray(x.aliases) ? x.aliases.filter((r) => r && String(r.from || '').trim() && String(r.to || '').trim()).map((r) => ({ from: String(r.from).trim(), to: String(r.to).trim() })).slice(0, 30) : d.aliases,
  };
}

// "Daniel" matches "Daniel", "Daniel Nguyen", "daniel" (the first word(s) of the name)
const startsWithName = (who, name) => { const b = fold(name); return !!b && new RegExp('^\\s*' + reEsc(b).replace(/\s+/g, '\\s+') + '(?![a-z0-9])').test(fold(who)); };
export const isNoComm = (R, agent) => (R.no_comm_agents || []).some((n) => startsWithName(agent, n));
export const isFreeNotary = (R, who) => (R.free_notary || []).some((n) => startsWithName(who, n));
// Postgres regex (~*) for "the agent is one of the no-commission names" (null = nobody)
export function noCommRegex(R) {
  const list = (R.no_comm_agents || []).map((n) => reEsc(n.trim()).replace(/\s+/g, '\\s+')).filter(Boolean);
  return list.length ? `^\\s*(${list.join('|')})\\M` : null;
}

// ---------- Trust ----------
export const trustDefault = (R, kind) => (R.trust_price[kind] ?? null);
export function attyFee(R, kind, date) {
  if (!['Single', 'Joint', 'Separate'].includes(kind)) return null;
  const old = R.atty_fee_old;
  if (old?.until && date && String(date).slice(0, 10) <= old.until) return old[kind] ?? null;
  return R.atty_fee[kind] ?? null;
}
export const notaryFee = (R, kind, who) => (isFreeNotary(R, who) ? 0 : (R.notary_fee[kind] ?? null));

// ---------- Life & IRA ----------
const isIra = (r) => /ira/i.test(r.class || '') || (!r.class && /ira/i.test(r.product || ''));
// "NL, LSW, National Life": any of these words in the carrier (short words must be a whole word)
function carrierHit(carrier, list) {
  const c = String(carrier || '');
  return String(list || '').split(',').map((w) => w.trim()).filter(Boolean).some((w) => {
    const re = reEsc(w).replace(/\s+/g, '\\s*');
    return new RegExp(w.length <= 3 ? `\\b${re}\\b` : re, 'i').test(c);
  });
}
const typedComm = (r) => (r.comm === null || r.comm === undefined || r.comm === '' ? null : Number(r.comm));
export function laIncome(R, r) {
  if (r.status === 'Cancelled') return null;
  const p = Number(r.premium);
  if (!p) return typedComm(r);
  if (!isIra(r)) return Math.round(p * R.life_months * 100) / 100;
  const hit = (R.ira_pct || []).find((x) => carrierHit(r.carrier, x.carrier));
  return hit ? Math.round(p * hit.pct) / 100 : typedComm(r);
}
// "2025", "2027+", "2025-2026", "" (= every year)
function yearsHit(spec, yr) {
  const t = String(spec || '').replace(/\s/g, '');
  if (!t) return true;
  return t.split(',').some((p) => {
    let m;
    if ((m = /^(\d{4})\+$/.exec(p))) return yr >= +m[1];
    if ((m = /^(\d{4})-(\d{4})$/.exec(p))) return yr >= +m[1] && yr <= +m[2];
    if ((m = /^(\d{4})$/.exec(p))) return yr === +m[1];
    return false;
  });
}
export const dealOf = (R, r) => {
  const yr = Number(String(r.d || r.pol_date || '').slice(0, 4));
  return (R.agent_deals || []).find((x) => startsWithName(r.agent, x.agent) && yearsHit(x.years, yr)) || null;
};
export function laShareAuto(R, r) {
  if (isNoComm(R, r.agent) || r.status === 'Cancelled') return null;
  const ira = isIra(r);
  const deal = dealOf(R, r);
  const pct = deal ? (ira ? deal.ira_pct : deal.life_pct) : null;
  if (pct !== null && pct !== undefined) {
    const inc = laIncome(R, r); if (inc === null) return null;
    return Math.round(inc * pct) / 100;
  }
  if (ira) {
    const p = Number(r.premium); if (!p) return null;
    const tier = [...(R.ira_share || [])].sort((a, b) => b.min - a.min).find((x) => p >= x.min);
    return tier ? tier.amt : null;
  }
  const inc = laIncome(R, r); return inc === null ? null : Math.round(inc * R.life_share_pct) / 100;
}
// v86: Cancelled or a no-commission agent (Daniel) = no agent share at all (also when one was typed)
export const laShare = (R, r) => (isNoComm(R, r.agent) || r.status === 'Cancelled' ? null : r.share_manual !== null && r.share_manual !== undefined && r.share_manual !== '' ? Number(r.share_manual) : laShareAuto(R, r));

// ---------- short names ----------
export function aliasOf(R, word) {
  const k = fold(word);
  const hit = (R.aliases || []).find((a) => fold(a.from) === k);
  return hit ? hit.to : word;
}

// short text for tooltips
export const usd0 = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export function shareHelp(R, r) {
  const deal = dealOf(R, r);
  if (deal) return `${deal.agent} ${deal.years || ''}: Life ${deal.life_pct ?? R.life_share_pct}% of Income, IRA ${deal.ira_pct ?? '-'}%`;
  if (isIra(r)) return 'IRA: ' + (R.ira_share || []).map((x) => (x.min ? `${usd0(x.amt)} if premium ${usd0(x.min)}+` : `else ${usd0(x.amt)}`)).join(', ');
  return `Life: ${R.life_share_pct}% of Income`;
}
export const incomeHelp = (R) => `Life: premium x ${R.life_months} · IRA: ` + (R.ira_pct || []).map((x) => `${x.carrier} ${x.pct}%`).join(', ');
