// The older pages a person can really open must not show fixed English. Pages nobody can reach are not listed here.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../..'), ex = {};
new Function('exports', ts.transpileModule(fs.readFileSync(path.join(root, 'lib/releaseCopy.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(ex);
const any = new Set(Object.keys(ex.RELEASE_COPY_KEYS).map(key => key.toLowerCase())), known = text => text in ex.RELEASE_COPY_KEYS || (/^[A-Z]/.test(text) && any.has(text.toLowerCase())) || !!ex.EXISTING_COPY_KEYS[text.toLowerCase()];
const sections = 'components/ecard/editor/sections';
const files = ['screens/HomeScreen.tsx', 'screens/UniverseLandingScreen.tsx', 'screens/UniverseDetailScreen.tsx', 'screens/DemoRestaurantScreen.tsx', 'components/StoryViewer.tsx', 'components/ErrorBoundary.tsx', 'screens/ecard/ECardEditScreen.tsx', 'components/ecard/wizard/TypePicker.tsx',
  ...['Profile', 'Contact', 'Social', 'Links', 'Media', 'TemplateColor', 'ImagesLayout', 'Typography', 'Civic', 'MobileBusiness', 'Advanced'].map(name => `${sections}/${name}Section.tsx`)];
// Names, and examples that read the same everywhere.
const same = text => !/[A-Za-z]{2}/.test(text) || ['Trattoria Tavvy', '· Pro'].includes(text) || /^https?:|@|^#|\d{5}|^e\.g\. \d+$/.test(text);
test('no fixed English on older pages people can open', () => {
  const found = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const say = (node, text) => found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text}`);
    // The shared pieces of the card editor pass these four through copy() themselves.
    const shared = file.startsWith(sections) ? ['title', 'label', 'placeholder'] : [];
    const visit = node => {
      if (ts.isJsxText(node)) { const text = node.text.replace(/\s+/g, ' ').trim(), tag = node.parent.openingElement?.tagName?.getText(); if (text && !same(text) && !(tag === 'SectionLabel' && known(text))) say(node, text); }
      if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer) && ['title', 'label', 'placeholder', 'accessibilityLabel'].includes(node.name.getText())) { const text = node.initializer.text; if (!same(text) && !(shared.includes(node.name.getText()) && known(text))) say(node, text); }
      if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) { const show = part => { if (!part) return; if (ts.isStringLiteralLike(part)) { if (!same(part.text)) say(part, part.text); } else if (ts.isConditionalExpression(part)) { show(part.whenTrue); show(part.whenFalse); } else if (ts.isBinaryExpression(part)) { show(part.right); } else if (ts.isParenthesizedExpression(part)) show(part.expression); }; show(node.expression); }
      if (ts.isCallExpression(node) && node.expression.getText() === 'Alert.alert') { for (const part of node.arguments) if (ts.isStringLiteralLike(part)) say(part, part.text); else if (ts.isArrayLiteralExpression(part)) for (const button of part.elements) for (const field of button.properties || []) if (field.name?.getText() === 'text' && ts.isStringLiteralLike(field.initializer)) say(field, field.initializer.text); }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, []);
});
