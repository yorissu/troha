/**
 * What a new profile starts with: Troha's own meals (lib/recipes.js), to keep, change or
 * delete like any other. Nothing else: goals are the person's own.
 */

import { RECIPES } from './recipes.js';

/** Troha's recipes as meals (lib/schema.js), each a copy. */
export function starterMeals() {
	return RECIPES.map((recipe) => ({
		id: recipe.id,
		name: recipe.name,
		groups: [...recipe.meals],
		kcal: recipe.kcal,
		protein: recipe.protein,
		minutes: null,
		keeps: recipe.keeps,
		ingredients: [...recipe.ingredients],
		steps: [...recipe.steps],
		tip: recipe.tip,
		sources: recipe.sources.map((source) => ({ ...source })),
	}));
}
