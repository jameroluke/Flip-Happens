// Produce a complete offline HTML file from the editable browser sources.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, '..', 'index.html'), 'utf8');
html = html.replace('<link rel="stylesheet" href="WebGame/src/styles.css">', () =>
  '<style>\n' + fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8') + '\n</style>');
for (const name of ['engine', 'economy', 'app']) {
  html = html.replace(`<script defer src="WebGame/src/${name}.js"></script>`, () =>
    `<script id="${name}">\n` + fs.readFileSync(path.join(root, `src/${name}.js`), 'utf8') + '\n</script>');
}
// The editable source defers external scripts. Inline scripts need the DOM first.
const scripts = [...html.matchAll(/<script id="(?:engine|economy|app)">[\s\S]*?<\/script>/g)].map(m => m[0]);
html = html.replace(/<script id="(?:engine|economy|app)">[\s\S]*?<\/script>/g, '');
html = html.replace('</body>', () => scripts.join('\n') + '\n</body>');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('Built dist/index.html — self-contained, offline ready.');
