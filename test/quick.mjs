// The short version of the tests (`npm run test:quick`): every test file on small samples, several at
// once, longest first. It says OK or shows the output of what failed. `npm test` is the thorough one.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const JOBS = [
  ['gen', 3, '3', 1234], ['monster', 1, '3'], ['render'], ['monster', 1, '0,1,2'], ['monster', 1, '5'], ['monster', 2, '6'], ['nav', 1], ['climb', 25, 1234, 1],
  ['gen', 4, '0,1,2,5', 1234], ['gen', 5, '6', 1234], ['airport', '1234,7', .5], ['play', 6, 1234, '--near', '--touch'], ['loose', 1234, 2], ['getup', 20], ['ground'], ['assist'], ['footage'], ['water'], ['seen'], ['crafted'],
];
const start = Date.now(), failed = [];
const run = ([name, ...args]) => new Promise(done => {
  const t = Date.now(), loader = name === 'monster' || name === 'loose' ? ['--import', './test/lib/three-loader.mjs'] : [];
  const p = spawn(process.execPath, [...loader, `test/${name}${name === 'play' ? '' : '.test'}.mjs`, ...args.map(String)], { cwd: new URL('..', import.meta.url) });
  let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => {
    console.log(`${code === 0 ? 'OK  ' : 'FAIL'} ${[name, ...args].join(' ')} (${Math.round((Date.now() - t) / 1000)} s)`);
    if (code !== 0) failed.push([name, out]);
    done();
  });
});
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => { while (JOBS.length) await run(JOBS.shift()); }));
for (const [name, out] of failed) console.log(`\n--- ${name}\n${out.slice(-6000)}`);
console.log(failed.length ? `FAILED: ${failed.length}` : `OK: the short tests (${Math.round((Date.now() - start) / 1000)} s)`);
process.exit(failed.length ? 1 : 0);
