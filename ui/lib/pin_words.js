/**
 * What's said about a PIN typed (the profile's PIN pad, a private goal's): after a try,
 * and while it has to wait after too many.
 */

/** After a try that wasn't right: 'wrong', 'nice-try' or 'error' (the vault's answers). */
export const PIN_REMARKS = {
	wrong: 'Wrong PIN',
	'nice-try': 'Nice try 😏',
	error: "Couldn't check the PIN. Try again",
};

/** "Too many tries. Try again in 45s" (or "in 3:05"). */
export function waitWords(seconds) {
	const left = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
	return `Too many tries. Try again in ${left}`;
}
