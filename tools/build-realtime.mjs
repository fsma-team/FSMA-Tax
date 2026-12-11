// Bundles @supabase/realtime-js into public/js/vendor/realtime.js (CSP is script-src 'self': no CDN).
// Run once after changing the version:  node tools/build-realtime.mjs
import { build } from 'esbuild';
await build({
  stdin: { contents: "export { RealtimeClient } from '@supabase/realtime-js';", resolveDir: process.cwd(), loader: 'js' },
  bundle: true, format: 'esm', platform: 'browser', minify: true, target: 'es2020',
  outfile: 'public/js/vendor/realtime.js', legalComments: 'none',
  banner: { js: '/* @supabase/realtime-js (MIT) - vendored for Pub Club Chat */' },
});
console.log('ok');
