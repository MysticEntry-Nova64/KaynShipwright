const { Linter } = require('eslint'),
  parser = require('@typescript-eslint/parser');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
process.chdir(path.join(__dirname, '..'));
const pairs = {
  semi: [['always'], 'let count=1', 'let count=1;'],
  'id-length': [
    [{ min: 2, exceptions: ['x', 'y', 'z', 'i', 'j', 'k', '_'], properties: 'never' }],
    'const q=pointer.x;',
    'const screenX=pointer.x; const screenY=pointer.y; const depth=pos.z;',
  ],
  'brace-style': [['1tbs', { allowSingleLine: true }], 'if (ok)\n{\n run();\n}', 'if (ok) { run(); }'],
  curly: [['all'], 'if(ok) run();', 'if(ok){run();}'],
  'comma-dangle': [['always-multiline'], 'const list=[\n1\n];', 'const list=[\n1,\n];'],
  'no-undefined': [[], 'let missing=undefined;', 'let missing;'],
  'no-dupe-keys': [[], 'const o={x:1,x:2};', 'const o={x:1,y:2};'],
  'no-cond-assign': [[], 'if (ok=true) {}', 'if (ok===true) {}'],
  'no-unsafe-finally': [
    [],
    'function f(){try{return 1;}finally{return 2;}}',
    'function f(){try{return 1;}finally{clear();}}',
  ],
  'no-unreachable': [[], 'function f(){return 1;go();}', 'function f(){go();return 1;}'],
  'no-fallthrough': [
    [],
    'switch(x){case 1:foo();case 2:bar();}',
    'switch(x){case 1:foo();break;case 2:bar();}',
  ],
  'no-constant-binary-expression': [[], 'const a={}||false;', 'const a=value||false;'],
};
const advisory = ['semi', 'id-length', 'brace-style', 'curly', 'comma-dangle', 'no-undefined'];
const files = ['src', 'tests', 'native', 'scripts', 'quality']
  .flatMap((dir) =>
    fs
      .readdirSync(dir, { recursive: dir !== 'quality', withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.relative('.', path.join(e.parentPath, e.name)).split(path.sep).join('/')),
  )
  .concat(
    fs.readdirSync('.').filter((f) => !['core-node.cjs', 'app.js', 'appearance-start.js'].includes(f)),
  )
  .filter((f) => /\.[cm]?[jt]s$/.test(f))
  .sort();
assert.ok(files.includes('src/editor.ts') && files.includes('tests/release-soak.cjs'));
const lint = new Linter(),
  conf = (rules) => ({ files: ['**/*.{ts,js,mjs,cjs}'], languageOptions: { parser }, rules });
const rules = {};
const evidence = {};
for (const [id, [opts, bad, good]] of Object.entries(pairs)) {
  const config = conf({ [id]: ['error', ...opts] });
  const start = performance.now();
  const check = (s) => lint.verify(s, config, 'sample.ts').map((m) => m.ruleId);
  assert.deepEqual(check(bad), [id]);
  assert.deepEqual(check(good), []);
  evidence[id] = { bad: check(bad), good: check(good), ms: performance.now() - start };
  rules[id] = [advisory.includes(id) ? 'warn' : 'error', ...opts];
}
let failures = 0;
const findings = [],
  start = performance.now();
for (const file of files) {
  const messages = lint.verify(fs.readFileSync(file, 'utf8'), conf(rules), file);
  for (const { ruleId, severity, line, column, message } of messages) {
    if (severity === 2 || !ruleId) failures++;
    findings.push({ file, ruleId, severity, line, column, message });
  }
}
const report = {
  files: files.length,
  ms: performance.now() - start,
  evidence,
  failures,
  counts: Object.fromEntries(
    Object.keys(rules).map((k) => [k, findings.filter((m) => m.ruleId === k).length]),
  ),
};
console.log(JSON.stringify(report, null, 2));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ report, findings }));
if (failures) {
  console.error(findings.filter((m) => m.severity === 2 || !m.ruleId).slice(0, 6));
  process.exitCode = 1;
}
const limits = require('./caps.json'),
  { excess } = require('./debt.cjs');
const introduced = excess(findings, limits);
if (introduced.length) {
  console.error('New style debt by file and rule', introduced.slice(0, 12));
  process.exitCode = 1;
}
