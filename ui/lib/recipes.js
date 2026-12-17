/**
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
	{
		id: 'curd-berry-jars', meals: ['breakfast'], name: 'Curd, yogurt and berry jar', kcal: 305, protein: 37, keeps: 'Fridge: 3 days',
		ingredients: ['150 g low-fat curd (liesa varškė)', '100 g Greek yogurt', 'a few strawberries, blueberries and raspberries (100 g)', '1 tbsp (10 g) chia seeds', '1 tsp honey, cinnamon'],
		steps: ['Stir the curd, yogurt and chia together in a jar.', 'Top with the berries, honey and cinnamon.', 'Refrigerate overnight: the chia softens.'],
		tip: '',
		sources: [{ name: 'Fit Foodie Finds: Cottage Cheese Protein Overnight Oats', url: 'https://fitfoodiefinds.com/cottage-cheese-protein-overnight-oats' }],
	},
	{
		id: 'egg-muffins', meals: ['breakfast'], name: 'Egg muffins (3)', kcal: 275, protein: 27, keeps: 'Fridge: 4 days',
		ingredients: ['2 eggs + 2 egg whites (or 60 ml from a carton)', '20 g hard cheese, grated', 'a strip of red pepper, a little onion', 'a few spinach leaves, 2 mushrooms', '3 cherry tomatoes, halved'],
		steps: ['Whisk the eggs; stir in the cheese and the vegetables, chopped small.', 'Fill 3 cups of a muffin tray; put a tomato half on each.', 'Bake at 180 °C for 18–20 minutes.'],
		tip: '',
		sources: [{ name: 'Sally\'s Baking Addiction: Breakfast Egg Muffins', url: 'https://sallysbakingaddiction.com/egg-muffins-recipe' }],
	},
	{
		id: 'egg-muffins-tuna', meals: ['breakfast'], name: 'Egg muffins with tuna (3)', kcal: 280, protein: 32, keeps: 'Fridge: 4 days',
		ingredients: ['2 eggs', '½ can tuna in its own juice, drained', '15 g hard cheese, grated', 'a strip of red pepper, a little onion, a few spinach leaves', '3 cherry tomatoes, halved'],
		steps: ['Whisk the eggs; stir in the tuna, cheese and vegetables, chopped small.', 'Fill 3 cups of a muffin tray; put a tomato half on each.', 'Bake at 180 °C for 18–20 minutes.'],
		tip: '',
		sources: [{ name: 'Premier Catch: Crustless Tuna Egg Muffins', url: 'https://www.premiercatch.com/blogs/recipes/crustless-tuna-quiche' }],
	},
	{
		id: 'scrambled-eggs-toast', meals: ['breakfast'], name: 'Scrambled eggs on toast', kcal: 295, protein: 24, keeps: 'Make it fresh: 5 minutes',
		ingredients: ['2 eggs + 2 egg whites (or 60 ml from a carton)', '1 slice soft wholegrain bread', '3 cherry tomatoes, a few cucumber and radish slices', 'chives or dill, salt, pepper'],
		steps: ['Whisk the eggs with a pinch of salt.', 'Stir in a non-stick pan on low heat until just set, 2–3 minutes (no fat needed).', 'Serve on the toast with the vegetables and herbs.'],
		tip: '',
		sources: [{ name: 'Food Network (Valerie Bertinelli): Soft Scrambled Eggs on Toast', url: 'https://www.foodnetwork.com/recipes/valerie-bertinelli/soft-scrambled-eggs-on-toast-12342618' }],
	},
	{
		id: 'yogurt-berry-smoothie', meals: ['breakfast'], name: 'Yogurt and berry smoothie', kcal: 300, protein: 26, keeps: 'Make it fresh: 3 minutes',
		ingredients: ['200 g Greek yogurt', '200 ml milk', '100 g frozen berries'],
		steps: ['Blend everything until smooth.'],
		tip: 'No chewing at all: good on days the braces were just tightened.',
		sources: [{ name: 'Well Plated: Greek Yogurt Smoothie', url: 'https://www.wellplated.com/greek-yogurt-smoothie/' }],
	},
	{
		id: 'avocado-egg-toast', meals: ['breakfast'], name: 'Avocado toast with eggs, tomato and radish', kcal: 340, protein: 18, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['1 slice soft wholegrain bread', '⅓ avocado, lemon juice, pepper', '2 eggs, soft-boiled', 'a few tomato, cucumber and radish slices', 'chilli flakes or paprika'],
		steps: ['Boil the eggs 7 minutes; cool them in cold water and peel.', 'Mash the avocado with lemon juice and pepper; spread it on the toast.', 'Top with the sliced eggs and vegetables.'],
		tip: '',
		sources: [{ name: 'NSW Health: Hard-Boiled Eggs on Toast with Avocado', url: 'https://www.nsw.gov.au/health-and-wellbeing/healthy-living/healthy-eating/healthy-recipes/hard-boiled-eggs-on-toast-avocado' }, { name: 'Feasting at Home: Avocado Toast with Radish and Egg', url: 'https://www.feastingathome.com/avocado-toast-zaatar-egg' }],
	},
	{
		id: 'shakshuka', meals: ['breakfast'], name: 'Shakshuka for one, with feta', kcal: 330, protein: 19, keeps: 'Make it fresh: 20 minutes',
		ingredients: ['2 eggs', '150 g canned tomatoes', '¼ red pepper, ¼ onion, 1 garlic clove', '1 tsp oil, cumin, paprika, salt', '15 g feta, parsley', '½ slice bread, to dip'],
		steps: ['Soften the pepper, onion and garlic in the oil with the spices in a small pan, 5 minutes.', 'Add the tomatoes; simmer 8 minutes.', 'Make two hollows, crack in the eggs; cover and cook 5–6 minutes, until the whites set.', 'Crumble the feta over; add the parsley.'],
		tip: '',
		sources: [{ name: 'Ugly Duckling Bakery: Shakshuka for One', url: 'https://uglyducklingbakery.com/mr-uglyducklingbakery-makes-shakshuka/' }],
	},
	{
		id: 'turkish-eggs', meals: ['breakfast'], name: 'Turkish eggs (çılbır)', kcal: 315, protein: 24, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['2 eggs', '100 g Greek yogurt, ½ garlic clove, salt', '½ tsp butter, ½ tsp paprika', 'dill', 'a few tomato and cucumber slices, 2 olives', '½ slice bread'],
		steps: ['Stir the grated garlic and salt into the yogurt; spread it in a bowl.', 'Poach the eggs in simmering water, 3 minutes; lay them on the yogurt.', 'Melt the butter with the paprika; drizzle it over; add dill.', 'Serve with the vegetables, olives and bread.'],
		tip: '',
		sources: [{ name: 'Tastes Better From Scratch: Turkish Eggs (Çılbır)', url: 'https://tastesbetterfromscratch.com/turkish-eggs/' }],
	},
	{
		id: 'breakfast-burrito', meals: ['breakfast'], name: 'Breakfast burrito with beans and avocado', kcal: 350, protein: 19, keeps: 'Make it fresh: 10 minutes; or wrap and freeze',
		ingredients: ['1 small tortilla (40 g)', '2 eggs, scrambled', '2 tbsp red kidney beans', 'a little avocado', 'a little tomato, red onion, red pepper and lettuce', 'lemon, cumin'],
		steps: ['Warm the beans with a pinch of cumin, mashing a few.', 'Scramble the eggs in a non-stick pan on low heat.', 'Fill the tortilla with the beans, eggs, avocado and vegetables; squeeze over lemon; roll it.'],
		tip: 'Braces: cut it in pieces rather than biting through.',
		sources: [{ name: 'American Heart Association: Egg, Avocado and Black Bean Breakfast Burrito', url: 'https://recipes.heart.org/recipes/egg-avocado-and-black-bean-breakfast-burrito' }],
	},
	{
		id: 'spinach-feta-omelette', meals: ['breakfast'], name: 'Spinach, mushroom and feta omelette', kcal: 265, protein: 24, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['2 eggs + 2 egg whites (or 60 ml from a carton)', 'a handful of spinach, 2 mushrooms, a little onion', '15 g feta', '½ tsp oil', '3 cherry tomatoes, a few cucumber slices'],
		steps: ['Soften the onion and mushrooms in the oil, 3 minutes; wilt in the spinach.', 'Pour in the beaten eggs; cook on low heat until nearly set.', 'Scatter the feta over half; fold it over.', 'Serve with the tomatoes and cucumber.'],
		tip: '',
		sources: [{ name: 'Closet Cooking: Mushroom, Spinach and Feta Omelet', url: 'https://www.closetcooking.com/mushroom-spinach-and-feta-omelet/' }],
	},
	{
		id: 'banana-egg-pancakes', meals: ['breakfast'], name: 'Banana and egg pancakes', kcal: 295, protein: 20, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['1 ripe banana', '1 egg + 2 egg whites (or 60 ml from a carton)', '½ tsp butter, for the pan', '50 g Greek yogurt', 'a few strawberries and blueberries'],
		steps: ['Mash the banana; whisk in the eggs.', 'Fry small pancakes in the buttered pan on low heat, 1–2 minutes a side.', 'Serve with the yogurt and berries.'],
		tip: '',
		sources: [{ name: 'Eggs.ca: Two-Ingredient Banana Pancakes', url: 'https://www.eggs.ca/recipes/two-ingredient-banana-pancakes' }],
	},
	{
		id: 'rainbow-yogurt-bowl', meals: ['breakfast'], name: 'Rainbow yogurt bowl', kcal: 305, protein: 21, keeps: 'Make it fresh: 5 minutes',
		ingredients: ['200 g Greek yogurt', '½ kiwi, 3 strawberries, a few blueberries, a few banana slices', '1 tbsp (10 g) chia seeds', '1 tsp honey'],
		steps: ['Spoon the yogurt into a bowl.', 'Lay the fruit on in stripes; scatter the chia; drizzle the honey.'],
		tip: '',
		sources: [{ name: 'Cleveland Clinic: Fruit and Yogurt Parfaits', url: 'https://health.clevelandclinic.org/recipe-fruit-and-yogurt-parfaits-infographic' }],
	},
	{
		id: 'chia-pudding', meals: ['breakfast'], name: 'Chia pudding with berries', kcal: 320, protein: 16, keeps: 'Fridge: 3 days',
		ingredients: ['200 ml milk', '2½ tbsp (25 g) chia seeds', '50 g Greek yogurt', 'a few raspberries and blueberries', '1 tsp honey, cinnamon'],
		steps: ['Whisk the chia into the milk with the honey and cinnamon; whisk again after 5 minutes.', 'Refrigerate overnight.', 'Top with the yogurt and berries.'],
		tip: '',
		sources: [{ name: 'Cleveland Clinic: Chia and Berry Breakfast Pudding', url: 'https://health.clevelandclinic.org/recipe-chia-and-berry-breakfast-pudding/' }],
	},
	{
		id: 'buckwheat-porridge', meals: ['breakfast'], name: 'Buckwheat porridge with milk and berries', kcal: 325, protein: 16, keeps: 'Fridge: 3 days',
		ingredients: ['45 g buckwheat (grikiai)', '150 ml milk, 50 ml water', 'a few berries (80 g)', '50 g Greek yogurt', '1 tsp honey, cinnamon'],
		steps: ['Cook the buckwheat in the water and milk with the cinnamon: the rice cooker’s porridge setting, or simmer 15 minutes, stirring, until soft.', 'Top with the berries, yogurt and honey.'],
		tip: '',
		sources: [{ name: 'Katie at the Kitchen Door: Clean Eating Buckwheat Porridge', url: 'https://katieatthekitchendoor.com/2015/02/02/clean-eating-buckwheat-porridge/' }],
	},
	{
		id: 'french-toast', meals: ['breakfast'], name: 'Cinnamon French toast with berries', kcal: 295, protein: 18, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['1 thick slice soft wholegrain bread', '1 egg, 2 tbsp milk, cinnamon', '½ tsp butter', '75 g Greek yogurt', 'a few strawberries and blueberries'],
		steps: ['Whisk the egg, milk and cinnamon; soak the bread in it on both sides.', 'Fry in the butter on medium-low heat, 2–3 minutes a side.', 'Serve with the yogurt and berries.'],
		tip: '',
		sources: [{ name: 'delicious. magazine: Healthy Cinnamon French Toast', url: 'https://www.deliciousmagazine.co.uk/recipes/healthy-cinnamon-french-toast/' }],
	},
	{
		id: 'salmon-avocado-toast', meals: ['breakfast'], name: 'Cured salmon and avocado toast with egg', kcal: 330, protein: 21, keeps: 'Make it fresh: 10 minutes',
		ingredients: ['1 slice soft wholegrain bread', '50 g home-cured salmon', 'a little avocado', '1 egg, soft-boiled', 'a few cucumber and radish slices, a little red onion', 'dill, lemon'],
		steps: ['Boil the egg 7 minutes; cool and peel.', 'Mash the avocado with lemon; spread it on the toast.', 'Top with the salmon, cucumber, radish, onion, the halved egg and dill.'],
		tip: '',
		sources: [{ name: 'Jerkyholic: Salmon Avocado Toast', url: 'https://www.jerkyholic.com/salmon-avocado-toast/' }, { name: 'Simply Scratch: Hot Smoked Salmon Avocado Bagel (the egg and radish)', url: 'https://www.simplyscratch.com/wprm_print/hot-smoked-salmon-avocado-bagel' }],
	},
	{
		id: 'tuna-avocado-toast', meals: ['breakfast'], name: 'Tuna and avocado toast', kcal: 245, protein: 19, keeps: 'Make it fresh: 5 minutes',
		ingredients: ['1 slice soft wholegrain bread', '½ can tuna in its own juice, drained', '¼ avocado', 'a little red onion, lemon juice, parsley', 'a few tomato and cucumber slices'],
		steps: ['Mash the avocado and tuna with lemon, the chopped onion, salt and pepper.', 'Spread it on the toast; top with the tomato, cucumber and parsley.'],
		tip: '',
		sources: [{ name: 'Food52: Tuna Avocado Toast', url: 'https://food52.com/recipes/86561-tuna-avocado-toast-recipe' }],
	},
	{
		id: 'tamagoyaki-breakfast', meals: ['breakfast'], name: 'Tamagoyaki (rolled omelette) with a little rice', kcal: 305, protein: 22, keeps: 'Fridge: 2 days',
		ingredients: ['2 eggs + 2 egg whites (or 60 ml from a carton)', '1 tsp soy sauce, 1 tsp honey', '½ tsp oil', '20 g rice (uncooked)', 'a few cucumber, radish and tomato slices'],
		steps: ['Whisk the eggs with the soy sauce, honey and 1 tbsp water.', 'Pour a thin layer into the oiled pan on medium-low heat; when nearly set, roll it to one side.', 'Add another thin layer under the roll; roll again; repeat until the egg is used.', 'Slice; serve with the rice and vegetables.'],
		tip: '',
		sources: [{ name: 'Just One Cookbook: Tamagoyaki (Japanese Rolled Omelette)', url: 'https://justonecookbook.com/recipes/tamagoyaki-japanese-rolled-omelette/' }],
	},
	{
		id: 'chicken-thighs-buckwheat', meals: ['lunch', 'dinner'], name: 'One-pan chicken thighs and buckwheat', kcal: 465, protein: 40, keeps: 'Fridge: 4 days',
		ingredients: ['150 g boneless chicken thighs', '50 g buckwheat (grikiai)', '¼ onion, ½ carrot', '1 tsp oil, 1 garlic clove, paprika, salt, pepper', '120 ml boiling water', 'a few broccoli florets', '3 cherry tomatoes, a few cucumber slices'],
		steps: ['Rinse the buckwheat and spread it in a small ovenproof dish.', 'Put the chicken in chunks on it, rubbed with the oil, garlic and spices; add the chopped onion and grated carrot.', 'Pour in the boiling water; cover with foil and bake at 180 °C for 50 minutes.', 'Steam the broccoli soft, 8 minutes; serve with the tomatoes and cucumber.'],
		tip: '',
		sources: [{ name: 'Alyona\'s Cooking: One-Pan Buckwheat with Chicken', url: 'https://www.alyonascooking.com/one-pan-buckwheat-with-chicken/' }],
	},
	{
		id: 'beef-lentil-stew', meals: ['lunch', 'dinner'], name: 'Curried beef and red lentil stew', kcal: 460, protein: 44, keeps: 'Fridge: 4 days; freezer: 3 months',
		ingredients: ['125 g lean beef mince', '50 g red lentils', '200 g canned tomatoes', 'a little onion, carrot, red pepper and celery', '1 garlic clove, a little ginger, a few drops of oil', '½ tsp curry powder, ½ tsp cumin, salt', '1 tbsp Greek yogurt, parsley'],
		steps: ['Soften the chopped vegetables, garlic and ginger in the oil with the spices, 5 minutes.', 'Brown the mince, 5 minutes.', 'Add the lentils, tomatoes and 150 ml water; simmer 20 minutes, until the lentils are soft.', 'Serve with the yogurt and parsley.'],
		tip: '',
		sources: [{ name: 'Food52: Curried Beef and Red Lentil Stew', url: 'https://food52.com/recipes/2978-curried-beef-and-red-lentil-stew' }],
	},
	{
		id: 'salmon-potatoes-beets', meals: ['lunch', 'dinner'], name: 'Dill-roasted salmon and potatoes, beet salad', kcal: 515, protein: 38, keeps: 'Fridge: 3 days',
		ingredients: ['150 g salmon', '130 g small potatoes', '1 tsp oil, dill, lemon, salt', '½ boiled beet (virtas burokėlis)', '1½ tbsp Greek yogurt, a little garlic', 'a few cucumber and radish slices'],
		steps: ['Roast the halved potatoes with the oil and salt at 200 °C for 25 minutes.', 'Put the salmon on the tray with dill and a slice of lemon; roast 12–15 minutes more.', 'Grate the beet; mix with the yogurt, garlic, dill and salt.', 'Serve with the cucumber and radish.'],
		tip: '',
		sources: [{ name: 'delicious. magazine: Dill-Roasted Salmon and New Potatoes', url: 'https://www.deliciousmagazine.co.uk/recipes/dill-roasted-salmon-and-new-potatoes/' }, { name: 'To Vima: Beetroot Salad (with yogurt and garlic)', url: 'https://www.tovima.com/food/greek-recipes/rotd-beetroot-salad/' }],
	},
	{
		id: 'tuna-rice-bowl', meals: ['lunch'], name: 'Rice bowl with tuna and avocado', kcal: 515, protein: 42, keeps: 'Cooked rice keeps 3–4 days',
		ingredients: ['60 g rice (uncooked)', '1 can tuna in its own juice, drained', '½ tsp mayonnaise, ½ tsp soy sauce', 'a little avocado', 'a few cucumber and radish slices, a little grated carrot', '1 boiled egg', '1 nori sheet, torn small; a pinch of bonito flakes'],
		steps: ['Cook the rice (rice cooker).', 'Mix the tuna with the mayonnaise and soy sauce.', 'Put it on the rice with the avocado, vegetables and halved egg.', 'Add the nori and bonito when you eat it.'],
		tip: 'Braces: tear the nori small; dry sheets cling to brackets.',
		sources: [{ name: 'Japanese Cooking 101: Tuna Mayo Rice Bowl', url: 'https://japanesecooking101.com/wprm_print/tuna-mayo-rice-bowl' }],
	},
	{
		id: 'salmon-rice-bowl', meals: ['lunch', 'dinner'], name: 'Rice bowl with salmon', kcal: 495, protein: 34, keeps: 'Cooked rice keeps 3–4 days',
		ingredients: ['50 g rice (uncooked)', '100 g salmon, baked or home-cured', 'a few cucumber and radish slices, a little grated carrot', '1 boiled egg', '1 nori sheet, torn small; a pinch of bonito flakes; 1 tsp soy sauce'],
		steps: ['Cook the rice (rice cooker).', 'Put the flaked salmon, vegetables and halved egg on it.', 'Add the nori, bonito and soy sauce when you eat it.'],
		tip: 'Braces: tear the nori small; dry sheets cling to brackets.',
		sources: [{ name: 'Sunset: Simple Salmon Chirashi', url: 'https://www.sunset.com/recipe/simple-salmon-chirashi' }],
	},
	{
		id: 'liver-mushrooms-buckwheat', meals: ['dinner'], name: 'Chicken liver, mushrooms, buckwheat', kcal: 415, protein: 32, keeps: 'Fridge: 3 days',
		ingredients: ['125 g chicken livers', '100 g mushrooms, ⅓ onion, a strip of red pepper', '1 tsp (5 g) butter', '50 g buckwheat', 'parsley, salt, pepper', '3 cherry tomatoes, a few cucumber slices'],
		steps: ['Cook the buckwheat with 100 ml water (rice cooker, or simmer 15 minutes).', 'Fry the sliced onion, pepper and mushrooms in the butter, 8 minutes.', 'Add the livers; cook 5 minutes, until just done.', 'Serve on the buckwheat with parsley, tomatoes and cucumber.'],
		tip: 'Liver is very rich in vitamin A: once a week at most.',
		sources: [{ name: 'Bonapeti: Chicken Livers with Mushrooms and Onions', url: 'https://bonapeti.com/recipes/r-14534-Chicken_Livers_with_Mushrooms_and_Onions' }, { name: 'Forager Chef: Buckwheat Kasha with Mushrooms and Onions', url: 'https://foragerchef.com/buckwheat-kasha-with-mushrooms-and-onions/' }],
	},
	{
		id: 'shrimp-couscous', meals: ['lunch', 'dinner'], name: 'One-pot couscous with shrimp and peas', kcal: 455, protein: 41, keeps: 'Fridge: 3 days',
		ingredients: ['150 g peeled shrimp (frozen, thawed)', '55 g couscous', '50 g frozen green peas', 'a strip of red pepper, 3 cherry tomatoes, a few spinach leaves', '½ tbsp olive oil, 1 garlic clove', '½ tsp cumin, ½ tsp smoked paprika, salt; 100 ml water; lemon, parsley'],
		steps: ['Fry the shrimp in the oil with the garlic and spices, 3 minutes; take them out.', 'Soften the pepper 2 minutes; add the water and peas; bring to the boil.', 'Stir in the couscous; cover, off the heat, 5 minutes.', 'Fluff it; fold in the shrimp, halved tomatoes and spinach; add lemon and parsley.'],
		tip: '',
		sources: [{ name: 'Jo Cooks: One Pot Couscous with Shrimp and Peas', url: 'https://www.jocooks.com/?p=11521' }],
	},
	{
		id: 'tuna-pasta-bake', meals: ['lunch', 'dinner'], name: 'Tuna pasta bake', kcal: 490, protein: 46, keeps: 'Fridge: 4 days',
		ingredients: ['60 g wholegrain pasta', '1 can tuna in its own juice, drained', '120 g canned tomatoes', 'a little onion, red pepper and mushroom, a handful of spinach', '3 olives, sliced', '30 g mozzarella', 'garlic, oregano or basil, salt'],
		steps: ['Boil the pasta 2 minutes less than the packet says; add the spinach for the last minute.', 'Soften the onion, pepper and mushroom; add the tomatoes and herbs, 5 minutes.', 'Mix in the pasta, tuna and olives; put it in a small dish and tear the mozzarella over.', 'Bake at 200 °C for 15 minutes.'],
		tip: 'A whole can: count it in your 2–3 cans of tuna a week.',
		sources: [{ name: 'HEART UK: Tuna Pasta Bake', url: 'https://www.heartuk.org.uk/tasty-recipes/recipe-detail/51-tuna-pasta-bake' }],
	},
	{
		id: 'beef-meatballs-mash', meals: ['lunch', 'dinner'], name: 'Beef meatballs in tomato sauce, baked potato', kcal: 445, protein: 42, keeps: 'Fridge: 4 days; meatballs freeze 3 months',
		ingredients: ['150 g lean beef mince', '1 tbsp grated onion', '200 g canned tomatoes, garlic, paprika, parsley, salt', '1 potato (200 g)', '1½ tbsp Greek yogurt, chives', 'a few cucumber and radish slices, dill'],
		steps: ['Bake the potato at 200 °C for 50–60 minutes, until soft.', 'Mix the mince with the onion and 1 tbsp water; roll 6 small balls.', 'Simmer them in the tomatoes with the garlic and paprika, 20 minutes; add parsley.', 'Split the potato; top with the yogurt and chives; serve with the cucumber and radish.'],
		tip: 'Braces: eat the soft inside of the potato; leave the skin if it\'s tough.',
		sources: [{ name: 'RNZ: Meatballs in Tomato Sauce', url: 'https://rnz.co.nz/collections/recipes/meatballs-in-tomato-sauce' }],
	},
	{
		id: 'cured-salmon-wrap', meals: ['lunch'], name: 'Cured salmon wrap with dill yogurt', kcal: 470, protein: 31, keeps: 'Make it fresh: 5 minutes; keeps 1 day',
		ingredients: ['1 tortilla wrap', '100 g home-cured salmon', '50 g Greek yogurt, dill, a little lemon', 'a few cucumber and tomato slices, a little red onion, 2 lettuce leaves', 'a little avocado'],
		steps: ['Stir the dill and lemon into the yogurt; spread it on the wrap.', 'Add the salmon, avocado and vegetables.', 'Roll it up and cut it in four.'],
		tip: 'Braces: eat it in small pieces rather than biting through.',
		sources: [{ name: 'Patagonia Provisions: Pink Salmon Wrap', url: 'https://www.patagoniaprovisions.com/blogs/recipes/pink-salmon-wrap' }],
	},
	{
		id: 'chilli-con-carne', meals: ['lunch', 'dinner'], name: 'Chilli con carne with rice and avocado', kcal: 515, protein: 36, keeps: 'Fridge: 4 days; freezer: 3 months',
		ingredients: ['100 g lean beef mince', '100 g red kidney beans (canned, drained)', '150 g canned tomatoes', 'a little onion, red and yellow pepper', 'garlic, cumin, smoked paprika, a pinch of cinnamon and chilli', '40 g rice (uncooked)', 'a little avocado, a few tomato slices, red onion, 1 tbsp Greek yogurt, lemon'],
		steps: ['Brown the mince with the onion and garlic; drain any fat.', 'Add the peppers and spices, 3 minutes; add the tomatoes and beans.', 'Simmer 20 minutes; cook the rice (rice cooker) meanwhile.', 'Serve with the avocado, tomato, onion, yogurt and lemon.'],
		tip: '',
		sources: [{ name: 'NHS Healthier Families: Chilli Con Carne', url: 'https://www.nhs.uk/healthier-families/recipes/chilli-con-carne/' }],
	},
	{
		id: 'shrimp-white-beans', meals: ['lunch', 'dinner'], name: 'Shrimp with white beans, tomatoes and spinach', kcal: 440, protein: 38, keeps: 'Fridge: 2 days',
		ingredients: ['120 g peeled shrimp', '150 g white beans (canned, drained)', '6 cherry tomatoes, a handful of spinach, a little red onion', '3 olives', '1 tsp olive oil, 2 garlic cloves, lemon, parsley', '30 g rice (uncooked)'],
		steps: ['Fry the shrimp in the oil, 2 minutes a side; take them out.', 'Soften the garlic and onion; add the halved tomatoes, 3 minutes.', 'Add the beans and a splash of water, 3 minutes; wilt in the spinach.', 'Put the shrimp back with the olives; add lemon and parsley; serve on rice (rice cooker).'],
		tip: '',
		sources: [{ name: 'Ontario Beans: Shrimp, White Bean and Tomato Skillet', url: 'https://ontariobeans.on.ca/recipe/lshrimp-white-bean-and-tomato-skillet/' }],
	},
	{
		id: 'chicken-burrito-bowl', meals: ['lunch', 'dinner'], name: 'Chicken burrito bowl with beans and avocado', kcal: 495, protein: 36, keeps: 'Fridge: 4 days (avocado fresh)',
		ingredients: ['120 g boneless chicken thighs', '45 g rice (uncooked)', '80 g red kidney beans (canned, drained)', 'a little avocado', 'a few tomato slices, red onion, red pepper, lettuce', '1½ tbsp Greek yogurt, lemon', '½ tsp oil, cumin, paprika, garlic, salt'],
		steps: ['Rub the chicken with the oil and spices; bake at 200 °C for 25 minutes, or pan-fry; slice it.', 'Cook the rice (rice cooker); warm the beans.', 'Put the rice, beans and chicken in a bowl with the vegetables and avocado.', 'Top with the yogurt and lemon.'],
		tip: '',
		sources: [{ name: 'Damn Delicious: Chicken Burrito Bowl Meal Prep', url: 'https://damndelicious.net/2017/05/12/chicken-burrito-bowl-meal-prep/' }],
	},
	{
		id: 'onigiri', meals: ['lunch'], name: 'Onigiri: tuna mayo and salmon (2)', kcal: 490, protein: 31, keeps: 'Best fresh; freezer: 1 month',
		ingredients: ['70 g Japanese short-grain rice (uncooked)', '½ can tuna, 1 tsp mayonnaise, a few drops of soy sauce', '50 g baked salmon, flaked, salt', '2 strips of nori', 'a few cucumber and radish slices, a little grated carrot, 3 cherry tomatoes'],
		steps: ['Cook the rice (rice cooker); let it cool until you can hold it.', 'Mix the tuna with the mayonnaise and soy sauce.', 'With wet, salted hands, shape two triangles of rice around the tuna and the salmon.', 'Wrap each in a nori strip when you eat it; serve with the vegetables.'],
		tip: 'Braces: use a thin nori strip, or none.',
		sources: [{ name: 'Just One Cookbook: Tuna Mayo Onigiri', url: 'https://www.justonecookbook.com/tuna-mayo-onigiri/' }, { name: 'Just One Cookbook: Salmon and Shio Kombu Onigiri', url: 'https://www.justonecookbook.com/salmon-and-shio-kombu-onigiri' }],
	},
	{
		id: 'zaru-soba', meals: ['lunch', 'dinner'], name: 'Zaru soba (cold soba with dipping sauce and wasabi)', kcal: 465, protein: 25, keeps: 'The sauce keeps 1 week; noodles fresh',
		ingredients: ['100 g soba noodles', 'dipping sauce: 80 ml water, a handful of bonito flakes, 4 tsp soy sauce, 1 tsp honey', 'wasabi, a strip of nori, cut fine', 'on the side: 1 soft-boiled egg, a few cucumber and radish slices'],
		steps: ['Make the sauce: bring the water to the boil, add the bonito, steep 5 minutes, strain; stir in the soy and honey; chill.', 'Boil the soba 4–5 minutes; rinse well under cold water, rubbing off the starch; drain.', 'Dip the noodles in the sauce as you eat, with a little wasabi and the nori.', 'Have the egg and vegetables alongside.'],
		tip: 'Pour some hot noodle water into the leftover sauce and drink it as a broth.',
		sources: [{ name: 'Just One Cookbook: Zaru Soba (Cold Soba Noodles)', url: 'https://www.justonecookbook.com/zaru-soba-cold-soba-noodles/' }],
	},
	{
		id: 'teriyaki-salmon-bowl', meals: ['lunch', 'dinner'], name: 'Teriyaki salmon bowl', kcal: 505, protein: 30, keeps: 'Fridge: 3 days',
		ingredients: ['110 g salmon', '50 g rice (uncooked)', 'sauce: 2 tsp soy sauce, 1 tsp honey, garlic, ginger', 'a few broccoli florets, a little grated carrot, a few cucumber slices', 'a little avocado'],
		steps: ['Cook the rice (rice cooker); steam the broccoli.', 'Pan-fry the salmon 3–4 minutes a side.', 'Add the sauce; let it bubble and coat the salmon, 1 minute.', 'Serve on the rice with the vegetables and avocado.'],
		tip: '',
		sources: [{ name: 'The Woks of Life: Salmon Teriyaki Bowls', url: 'https://thewoksoflife.com/salmon-teriyaki-bowls/' }],
	},
	{
		id: 'yogurt-berry-bites', meals: ['dessert'], name: 'Frozen yogurt-berry bites with dark chocolate (6)', kcal: 190, protein: 10, keeps: 'Freezer: 1 month',
		ingredients: ['100 g Greek yogurt', '½ tsp honey', '30 g berries', '15 g dark chocolate (70% or more)'],
		steps: ['Stir the honey into the yogurt; fold in the berries.', 'Spoon 6 small blobs onto baking paper; freeze 2 hours.', 'Dip them in the melted chocolate; freeze 30 minutes more.'],
		tip: 'Braces: let them thaw 5 minutes; a rock-hard bite can knock a bracket off.',
		sources: [{ name: 'Florida Milk: Chocolate-Dipped Frozen Yogurt Berry Bites', url: 'https://www.floridamilk.com/in-the-kitchen/recipes/appetizers/chocolate-dipped-frozen-yogurt-berry-bites.stml' }],
	},
	{
		id: 'baked-curd-pots', meals: ['dessert'], name: 'Baked curd pot', kcal: 210, protein: 28, keeps: 'Fridge: 4 days',
		ingredients: ['125 g low-fat curd', '1 egg', '1 tsp honey, a little lemon zest', '50 g berries'],
		steps: ['Blend the curd, egg, honey and zest.', 'Bake in a ramekin at 180 °C for 25 minutes; chill.', 'Top with the berries.'],
		tip: '',
		sources: [{ name: 'TV3: Varškės apkepas', url: 'https://www.tv3.lt/receptas/383/varskes-apkepas' }],
	},
	{
		id: 'chocolate-curd-mousse', meals: ['dessert'], name: 'Chocolate curd mousse', kcal: 165, protein: 23, keeps: 'Fridge: 3 days',
		ingredients: ['125 g low-fat curd', '1 heaped tsp (7 g) cocoa', '2 tsp honey', '2 tbsp milk'],
		steps: ['Blend until completely smooth.', 'Chill.'],
		tip: '',
		sources: [{ name: 'The Big Man\'s World: Cottage Cheese Chocolate Mousse', url: 'https://thebigmansworld.com/cottage-cheese-chocolate-mousse/' }],
	},
	{
		id: 'banana-curd-ice-cream', meals: ['dessert'], name: 'Banana and yogurt ice cream', kcal: 180, protein: 10, keeps: 'Eat it now, or freeze 1 hour',
		ingredients: ['1 banana, sliced and frozen', '100 g Greek yogurt', 'cinnamon'],
		steps: ['Blend until creamy.', 'Eat right away, or freeze 1 hour to scoop it.'],
		tip: '',
		sources: [{ name: 'Eating Bird Food: 2-Ingredient Banana Frozen Yogurt', url: 'https://www.eatingbirdfood.com/?p=119379' }],
	},
	{
		id: 'baked-apple-curd', meals: ['dessert'], name: 'Baked apple with yogurt', kcal: 170, protein: 7, keeps: 'Best warm',
		ingredients: ['1 apple', '1 tsp honey, cinnamon', '75 g Greek yogurt'],
		steps: ['Core the apple; fill it with the honey and cinnamon.', 'Bake at 180 °C for 25 minutes, until soft.', 'Serve with the yogurt on top.'],
		tip: '',
		sources: [{ name: 'SheerLuxe: Baked Apple with Honey, Nuts and Greek Yogurt', url: 'https://sheerluxe.com/life/food/recipes/baked-apple-honey-nuts-greek-yogurt' }],
	},
	{
		id: 'curd-pancakes', meals: ['dessert'], name: 'Curd pancakes (varškėčiai, 3)', kcal: 260, protein: 29, keeps: 'Fridge: 3 days',
		ingredients: ['125 g low-fat curd', '1 egg', '1 tbsp (10 g) flour, and a little for dusting', '1 tsp honey', '1 tsp (5 g) butter, for frying'],
		steps: ['Mix the curd, egg, flour and honey; shape 3 small patties and dust them with flour.', 'Fry 3 minutes a side in the butter, on low heat.', 'Top with berries or Greek yogurt.'],
		tip: '',
		sources: [{ name: 'TV3: Varškėčiai su grietine', url: 'https://www.tv3.lt/receptas/228/varskeciai-su-grietine' }],
	},
];

const BY_MEAL = new Map(MEALS.map((meal) => [meal, RECIPES.filter((recipe) => recipe.meals.includes(meal))]));

/** The recipes for `meal` (one of MEALS), in a fixed order; [] for anything else. */
export function recipesFor(meal) {
	return BY_MEAL.get(meal) ?? [];
}

const BY_ID = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));

/** The recipe with `id`, or null. */
export function recipeById(id) {
	return BY_ID.get(id) ?? null;
}
