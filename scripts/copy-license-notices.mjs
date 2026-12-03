import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = resolve(root, 'dist/licenses');
mkdirSync(destination, { recursive: true });
for (const name of ['react', 'react-dom', 'scheduler', 'three', 'lucide-react', '@fontsource-variable/dm-sans', '@fontsource/ibm-plex-mono']) {
  copyFileSync(resolve(root, 'node_modules', name, 'LICENSE'),
    resolve(destination, name.replaceAll('/', '-').replaceAll('@', '') + '.txt'));
}
for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) copyFileSync(resolve(root, name), resolve(root, 'dist', name));
console.log('Included application, dependency and font license notices in dist/.');
