import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heroToolpath, renderSprite } from '../src/lib/design/ornaments/sprite.js';
import { SPRITE_FILE } from '../src/lib/design/ornaments/presets.js';
import { ridgeFiles } from '../src/lib/design/ridge/ridge.js';
import { orgActivity } from '../src/lib/github/org-stats.js';

// Precompute the toolpath ornaments so pages neither run the geometry in the
// browser nor inline the same paths on every page.
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const spritePath = join(root, 'static', SPRITE_FILE);
const heroPath = join(root, 'src/lib/design/ornaments/hero.json');

const sprite = renderSprite();
mkdirSync(dirname(spritePath), { recursive: true });
writeFileSync(spritePath, sprite);
writeFileSync(heroPath, `${JSON.stringify(heroToolpath())}\n`);
console.log(
	`[build-ornaments] wrote ${(sprite.length / 1024).toFixed(1)} KB sprite to ${spritePath} and the hero toolpath to ${heroPath}`
);

// The "Last 12 months" mountains on /insights, drawn from the same committed
// snapshots the page reads, so art and numbers change together.
const snapshot = (name) => JSON.parse(readFileSync(join(root, 'src/lib/github', name), 'utf8'));
for (const { file, svg } of ridgeFiles(
	orgActivity(snapshot('orgs.json'), snapshot('github.json'))
)) {
	writeFileSync(join(root, 'static', file), svg);
	console.log(`[build-ornaments] wrote ${(svg.length / 1024).toFixed(1)} KB to static/${file}`);
}
