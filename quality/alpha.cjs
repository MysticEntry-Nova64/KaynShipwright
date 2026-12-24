const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict');
process.chdir(path.join(__dirname, '..'));
const tsc = path.resolve('node_modules/typescript/bin/tsc');
const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'alpha-'));
const cases = {
  noUnusedLocals: ['const forgotten=2;', 'export const answer=2;', 6133],
  noUnusedParameters: [
    'export function test(arg:number){}',
    'export function test(arg:number){return arg;}',
    6133,
  ],
  noImplicitReturns: [
    'export function choose(ok:boolean){if(ok)return 2;}',
    'export function choose(ok:boolean){if(ok)return 2;return undefined;}',
    7030,
  ],
  allowUnreachableCode: ['function f(){return; f();}', 'function f(){return;}', 7027],
  noFallthroughCasesInSwitch: [
    'function f(x:number){switch(x){case 0:x++;case 1:return x;}}',
    'function f(x:number){switch(x){case 0:x++;break;case 1:return x;}}',
    7029,
  ],
  strictNullChecks: ['const value:number=undefined;', 'const value:number|undefined=undefined;', 2322],
};
function run(args, fixture = false) {
  const t = performance.now(),
    r = cp.spawnSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', ...args], {
      cwd: fixture ? temp : process.cwd(),
      encoding: 'utf8',
    });
  if (r.error || r.stderr || ![0, 1, 2].includes(r.status)) throw Error(r.error || r.stderr || r.status);
  return {
    ms: performance.now() - t,
    status: r.status,
    messages: r.stdout.trim().split(/\r?\n/).filter(Boolean),
  };
}
const out = {};
try {
  for (const [name, [bad, good, code]] of Object.entries(cases)) {
    const flag = ['--' + name, name === 'allowUnreachableCode' ? 'false' : 'true'];
    const sample = (text) => {
      fs.writeFileSync(path.join(temp, 'fixture.ts'), 'export {};' + text);
      return run([...flag, '--skipLibCheck', 'fixture.ts'], true);
    };
    const fail = sample(bad),
      pass = sample(good);
    assert.equal(pass.status, 0, JSON.stringify(pass));
    assert.equal(fail.messages.length, 1);
    assert.match(fail.messages[0], new RegExp('TS' + code + ':'));
    out[name] = { fail, pass, project: run(flag) };
    console.log(name, out[name].project.messages.length);
  }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
} finally {
  fs.unlinkSync(path.join(temp, 'fixture.ts'));
  fs.rmdirSync(temp);
}
