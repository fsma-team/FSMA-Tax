// Usage: node tools/analyze-dump.mjs path/to/wogcrm.sql
// Prints what the import would do (no data is sent anywhere).
import fs from 'node:fs';
import { parseDump, analyze } from '../public/js/legacy.js';
const text = fs.readFileSync(process.argv[2], 'utf8');
const t0 = Date.now();
const tables = parseDump(text);
const { items, summary } = analyze(tables);
console.log(JSON.stringify(summary, null, 2));
console.log('parsed in', Date.now() - t0, 'ms');
if (process.argv[3] === '--sample') console.log(JSON.stringify(items.slice(0, 2), null, 2));
