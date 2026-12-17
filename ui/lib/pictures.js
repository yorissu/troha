/**
 * Profile pictures: Troha's own icons a profile can show on the picker (its id is kept
 * in people.json, beside the name). null: the plain one.
 */

export const PICTURES = [
	{ id: 'pic_cat', label: 'Cat' },
	{ id: 'pic_dog', label: 'Dog' },
	{ id: 'pic_fox', label: 'Fox' },
	{ id: 'pic_owl', label: 'Owl' },
	{ id: 'pic_bear', label: 'Bear' },
	{ id: 'pic_rabbit', label: 'Rabbit' },
	{ id: 'pic_fish', label: 'Fish' },
	{ id: 'pic_bird', label: 'Bird' },
	{ id: 'pic_flower', label: 'Flower' },
	{ id: 'pic_leaf', label: 'Leaf' },
	{ id: 'pic_tree', label: 'Tree' },
	{ id: 'pic_sun', label: 'Sun' },
	{ id: 'pic_moon', label: 'Moon' },
	{ id: 'pic_star', label: 'Star' },
	{ id: 'pic_mountain', label: 'Mountain' },
	{ id: 'pic_heart', label: 'Heart' },
	{ id: 'pic_rocket', label: 'Rocket' },
	{ id: 'pic_coffee', label: 'Coffee' },
	{ id: 'pic_music', label: 'Music' },
	{ id: 'pic_bike', label: 'Bike' },
];

const PLAIN_PICTURE = 'account';

/** A picture's icon: its own, if it's one of these, else the plain one. */
export function pictureIcon(id) {
	return PICTURES.some((picture) => picture.id === id) ? id : PLAIN_PICTURE;
}

/** A picture for someone new: the first not taken yet (or the first). */
export function freePicture(taken) {
	return (PICTURES.find((picture) => !taken.includes(picture.id)) ?? PICTURES[0]).id;
}
