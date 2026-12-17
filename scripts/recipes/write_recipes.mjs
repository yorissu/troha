
// Writes ui/lib/recipes.js from recipes.mjs (the approved recipes, nutrition computed). Usage: node scripts/recipes/write_recipes.mjs ui/lib/recipes.js
import { writeFileSync } from 'node:fs';
import { R, nutrition } from './recipes.mjs';
// The meals a recipe is for, from its `for` ('Lunch or dinner': both).
const FOR = { Breakfast: ['breakfast'], Lunch: ['lunch'], Dinner: ['dinner'], 'Lunch or dinner': ['lunch', 'dinner'], Dessert: ['dessert'] };
// In Troha: the approved ones.
const keep = R.filter((r) => r.state === 'approved').map((r) => {
	if (!FOR[r.for]) throw new Error(`${r.id}: unknown "for" ${r.for}`);
	return { id: r.id, meals: FOR[r.for], name: r.name, ...nutrition(r), keeps: r.keeps, ingredients: r.ingredients.map(([text]) => text),
	steps: r.steps, tip: r.tip, sources: r.from };
});
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const lines = (list) => `[${list.map(q).join(', ')}]`;
const body = keep.map((r) => `\t{
\t\tid: ${q(r.id)}, meals: ${lines(r.meals)}, name: ${q(r.name)}, kcal: ${r.kcal}, protein: ${r.protein}, keeps: ${q(r.keeps)},
\t\tingredients: ${lines(r.ingredients)},
\t\tsteps: ${lines(r.steps)},
\t\ttip: ${q(r.tip)},
\t\tsources: [${r.sources.map(([n, u]) => `{ name: ${q(n)}, url: ${q(u)} }`).join(', ')}],
\t},`).join('\n');
writeFileSync(process.argv[2], `/**
 * Troha's own recipes: high in protein, low in calories, soft enough for braces, made
 * from everyday food in Lithuanian shops. A new profile starts with them as its meals
 * (lib/starter.js), grouped Breakfast, Lunch, Dinner, Dessert. Each is a published
 * recipe (its sources), made into one serving (multiply it for a batch) and adjusted to
 * the diet; kcal and protein (g) are for that serving, from typical nutrition values.
 * Generated: edit scripts/recipes/recipes.mjs, then run scripts/recipes/write_recipes.mjs.
 *
 * A recipe: { id, meals (what it's for: some of MEALS), name, kcal, protein, keeps (how
 * long it keeps, for meal prep), ingredients: [lines], steps: [lines], tip (or ''),
 * sources: [{ name, url }] (the recipes it's based on) }. The ids never change.
 */

/** The meals a goal can be, in the order they're offered. */
export const MEALS = ['breakfast', 'lunch', 'dinner', 'dessert'];

export const RECIPES = [
${body}
];

const BY_MEAL = new Map(MEALS.map((meal) => [meal, RECIPES.filter((recipe) => recipe.meals.includes(meal))]));

/** The recipes for \`meal\` (one of MEALS), in a fixed order; [] for anything else. */
export function recipesFor(meal) {
	return BY_MEAL.get(meal) ?? [];
}

const BY_ID = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));

/** The recipe with \`id\`, or null. */
export function recipeById(id) {
	return BY_ID.get(id) ?? null;
}
`);
console.log(keep.length, 'recipes');
