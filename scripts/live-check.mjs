// Read-only: asks the live site whether each page is its own page or the home page fallback
// (nginx try_files serves index.html for any unknown path). Usage:
//   node scripts/live-check.mjs [baseUrl]      default https://urbaneclipse.oratio.co
// Exit code 1 if any page falls back.
const base = (process.argv[2] || 'https://urbaneclipse.oratio.co').replace(/\/$/, '');
const paths = ['/', '/de/', '/plan/', '/impressum/', '/datenschutz/'];
const get = async (p) => {
  const r = await fetch(base + p, { redirect: 'follow' });
  return { status: r.status, body: await r.text() };
};
const home = await get('/');
const junk = await get('/__no-such-page-' + Date.now() + '/');
const fallback = junk.body; // what an unknown path returns
let bad = 0;
for (const p of paths) {
  const { status, body } = await get(p);
  const isFallback = p !== '/' && (body === fallback || body === home.body);
  if (isFallback || status !== 200) bad++;
  console.log(`${p.padEnd(14)} ${status} ${p === '/' ? 'home' : isFallback ? 'FALLBACK (home page)' : 'own page'}`);
}
process.exit(bad ? 1 : 0);
