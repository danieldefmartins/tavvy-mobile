const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const registration = fs.readFileSync(path.join(root, 'components/pros/ProBusinessForm.tsx'), 'utf8');
const tree = ts.createSourceFile('registration.tsx', registration, ts.ScriptTarget.Latest, true);
function declaration(name) {
  let found;
  function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(tree) === name) found = node; ts.forEachChild(node, visit); }
  visit(tree);
  assert(found, name);
  return `const ${found.getText(tree)};`;
}
function build(name, scope) {
  const code = ts.transpileModule(declaration(name), {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
  return new Function(...Object.keys(scope), `${code}; return ${name};`)(...Object.values(scope));
}
function harness(os, fail = false, sold = true) {
  const calls = [], form = {business_name:'Demo', phone:'1', email:'a@b.co', description:'', years:'', license:'', insured:false, radius:'25', specialties:[], trade:'cleaning', areaText:'Boston, MA', area:{city:'Boston',state:'MA',zip:'02110'}};
  const run = build('save', {IAP_ENABLED:sold, Platform:{OS:os}, form, mode:'join', user:{id:'u'}, providerId:'', DRAFT:'d', working:{current:false}, setBusy(){}, setSaved(){}, setProblem:text=>text&&calls.push(['problem',text]), console:{warn(){}},
    supabase:{from:table=>({insert:async row=>{calls.push(['insert',table,row.user_id]);return {error:fail?Error('offline'):null};}})}, AsyncStorage:{removeItem:async()=>{}}, navigation:{replace:route=>calls.push(['route',route])}});
  return {run,calls};
}
test('iOS registration creates the business before routing to StoreKit and never grants a subscription', async()=>{
  const h=harness('ios');await h.run();assert.deepEqual(h.calls,[['insert','pro_providers','u'],['route','ProsPaywall']]);
});
test('while plans are not sold in the app, iOS registration goes straight to the business page',async()=>{
  const h=harness('ios',false,false);await h.run();assert.deepEqual(h.calls.at(-1),['route','ProsDashboard']);
});
test('failed registration keeps the form and does not navigate',async()=>{
  const h=harness('ios',true);await h.run();assert.equal(h.calls[1][0],'problem');assert.equal(h.calls.length,2);
});
test('other phones reach the dashboard without a paid tier being granted',async()=>{
  const h=harness('android');await h.run();assert.deepEqual(h.calls.at(-1),['route','ProsDashboard']);assert.equal(h.calls.length,2);
});
test('every literal destination in the eCard hub and Pros registration exists in the app navigator',()=>{
  const app=fs.readFileSync(path.join(root,'App.tsx'),'utf8');
  const routes=new Set([...app.matchAll(/\.Screen\s+name="([^"]+)"/g)].map(m=>m[1]));
  for(const file of ['screens/ecard/ECardHubScreen.tsx','components/pros/ProBusinessForm.tsx','screens/ProsHomeScreen.tsx','screens/ProsRequestScreen.tsx']){
    const source=fs.readFileSync(path.join(root,file),'utf8');
    for(const match of source.matchAll(/navigation\.(?:navigate|replace)\('([^']+)'/g)) assert(routes.has(match[1]),`${file}: ${match[1]} must be reachable`);
  }
});
