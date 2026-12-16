// Produce a complete offline HTML file from the editable browser sources.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, '..', 'index.html'), 'utf8');
const iconPath = 'assets/flip-happens-icon-128.png';
const icon = fs.readFileSync(path.join(root, iconPath)).toString('base64');
html = html.replaceAll(`WebGame/${iconPath}`, `data:image/png;base64,${icon}`);
html = html.replace('<link rel="stylesheet" href="WebGame/src/styles.css">', () =>
  '<style>\n' + fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8') + '\n</style>');
const modules = ['engine', 'economy', 'progression', 'app'];
for (const name of modules) {
  html = html.replace(`<script defer src="WebGame/src/${name}.js"></script>`, () =>
    `<script id="${name}">\n` + fs.readFileSync(path.join(root, `src/${name}.js`), 'utf8') + '\n</script>');
}
// The editable source defers external scripts. Inline scripts need the DOM first.
const inlineScripts = new RegExp(`<script id="(?:${modules.join('|')})">[\\s\\S]*?<\\/script>`, 'g');
const scripts = [...html.matchAll(inlineScripts)].map(match => match[0]);
html = html.replace(inlineScripts, '');
html = html.replace('</body>', () => scripts.join('\n') + '\n</body>');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('Built dist/index.html — self-contained, offline ready.');
