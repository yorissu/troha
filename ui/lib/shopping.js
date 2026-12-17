/**
 * A shopping list for the meals coming up (the meal each meal goal gets on each day
 * planned: lib/planner.js). The meals' ingredients are written for people ("150 g
 * low-fat curd"), so they aren't added up by weight: a line that comes more than once
 * (the same meal on two days, or the same thing in two meals) is listed once, with
 * how many times it's needed.
 */

/**
 * @param {Array<{ day: string, label: string, meals: Array<{ title: string, recipe: object }> }>} days
 *   each day, in order: its label (e.g. "Tue, Dec 8") and its meals (each { title: what it's for, recipe: the meal })
 * @returns {{ meals: Array<{ day: string, label: string, title: string, recipe: string }>,
 *   items: Array<{ text: string, count: number }> }}  the meals it's for, and what to buy
 */
export function shoppingList(days) {
	const meals = [];
	const items = new Map(); // the line, tidied (case, spaces) -> { text, count }
	for (const { day, label, meals: dayMeals } of days) {
		for (const { title, recipe } of dayMeals) {
			meals.push({ day, label, title, recipe: recipe.name });
			for (const line of recipe.ingredients) {
				const key = line.trim().replace(/\s+/g, ' ').toLowerCase();
				const item = items.get(key);
				if (item) item.count += 1;
				else items.set(key, { text: line.trim(), count: 1 });
			}
		}
	}
	return { meals, items: [...items.values()] };
}
