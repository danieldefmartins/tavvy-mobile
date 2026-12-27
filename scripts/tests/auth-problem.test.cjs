const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), ts = require('typescript');
const load = file => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'commonjs' } }).outputText)(m, m.exports, require); return m.exports; };
test('sign-in problems say what to do, never the raw service text', () => {
  const { authProblem } = load('lib/authProblem.ts');
  assert.match(authProblem({ message: 'Invalid login credentials' }), /do not match/);
  assert.match(authProblem({ code: 'email_not_confirmed' }), /link we emailed/);
  assert.match(authProblem({ code: 'over_email_send_rate_limit' }), /wait a minute/);
  assert.match(authProblem(new Error('duplicate key violates x')), /did not work/);
});
