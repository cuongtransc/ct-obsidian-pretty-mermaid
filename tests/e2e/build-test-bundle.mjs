import esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');

await esbuild.build({
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  outfile: path.join(__dirname, 'plugin-bundle.js'),
  format: 'iife',
  globalName: 'PluginModule',
  platform: 'browser',
  target: 'es2020',
  external: [],
  // Replace 'obsidian' import with our mock
  plugins: [{
    name: 'obsidian-mock',
    setup(build) {
      build.onResolve({ filter: /^obsidian$/ }, () => ({
        path: path.join(__dirname, 'obsidian-shim.js'),
      }));
    },
  }],
});

console.log('Test bundle built: tests/e2e/plugin-bundle.js');

// Pele, the renderer Obsidian uses, as a global for pele-page.html.
await esbuild.build({
  entryPoints: ['pele'],
  absWorkingDir: root,
  bundle: true,
  outfile: path.join(__dirname, 'pele-bundle.js'),
  format: 'iife',
  globalName: 'pele',
  platform: 'browser',
  target: 'es2020',
});

console.log('Test bundle built: tests/e2e/pele-bundle.js');
