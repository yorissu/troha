
/**
 * Censoring: sensitive text (titles, values) is never shown while Troha is locked.
 * The app says once, at the top, whether it's locked (provideCensor); every Text
 * marked `sensitive` asks (useCensor) and draws a blank bar instead. Nothing above
 * the primitives has to remember to hide anything.
 */

import { getContext, setContext } from 'svelte';

const KEY = Symbol('censor');

/** @param {() => boolean} isCensored True while sensitive things must not show. */
export function provideCensor(isCensored) {
	setContext(KEY, isCensored);
}

/** @returns {() => boolean} */
export function useCensor() {
	return getContext(KEY) ?? (() => false);
}
