// Embarque les articles Markdown (content/ressources) dans un module TS :
// sur Cloudflare Workers il n'y a pas de disque, fs.readdirSync échouerait à l'exécution.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, 'content', 'ressources');
const files = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
mkdirSync(join(root, 'src', 'generated'), { recursive: true });
writeFileSync(join(root, 'src', 'generated', 'ressources.ts'), `// Généré par scripts/gen-content.mjs — ne pas modifier.\nexport const RESSOURCES: Record<string, string> = ${JSON.stringify(files)};\n`);
console.log(`gen-content : ${Object.keys(files).length} articles`);
