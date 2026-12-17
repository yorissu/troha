
// Lists every recipe with its kcal and protein, and the heaviest possible day. Usage: node scripts/recipes/check.mjs
import { R, nutrition } from './recipes.mjs';
const CAP = { Breakfast: 350, Dessert: 260 }; const MAIN = 530;
const seen = new Set(); let bad = 0;
for (const r of R) {
	if (seen.has(r.id)) { console.log('dup', r.id); bad++; } seen.add(r.id);
	const { kcal, protein } = nutrition(r); const cap = CAP[r.for] ?? MAIN;
	console.log(`${kcal > cap ? '!!' : '  '} ${r.state.padEnd(8)} ${r.for.padEnd(15)} ${String(kcal).padStart(4)} kcal ${String(protein).padStart(3)} g  ${r.name}`);
	if (kcal > cap) bad++;
}
const by = (f) => R.filter(f).map(nutrition);
const max = (l) => Math.max(...l.map((n) => n.kcal));
console.log('heaviest day:', max(by((r) => r.for === 'Breakfast')) + 2 * max(by((r) => r.kind === 'meal' && r.for !== 'Breakfast')) + max(by((r) => r.kind === 'dessert')), 'bad', bad);
