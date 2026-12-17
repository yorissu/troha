
/**
 * Numbers as people type and read them: entering a value on a keypad (one digit at a
 * time, with a decimal point), and showing values with the right number
 * of decimals.
 *
 * An entry is kept as text while it's typed ("72.", "-0.5", ""), so nothing typed is
 * lost or rounded half-way; value() turns it into a number once it's done.
 */

const MAX_DIGITS = 12; // more than this is surely a slip of the finger (and loses precision)

/**
 * The entry after pressing `key` ('0'–'9', '.' or 'back'). The keypad types no minus
 * sign, but an entry may start with one (a value entered on a phone, edited here).
 * @param {string} text  the entry so far
 * @param {string} key
 * @param {{decimals: number}} rules  how many decimals are allowed
 * @returns {string} the new entry (unchanged if the key doesn't fit)
 */
export function typeKey(text, key, { decimals }) {
	const negative = text.startsWith('-');
	const body = negative ? text.slice(1) : text;
	const [whole, fraction] = body.split('.');
	if (key === 'back') return text.slice(0, -1) === '-' ? '' : text.slice(0, -1);
	if (key === '.') {
		if (decimals <= 0 || fraction !== undefined) return text;
		return `${negative ? '-' : ''}${whole || '0'}.`;
	}
	if (!/^[0-9]$/.test(key)) return text;
	if (body.replace('.', '').length >= MAX_DIGITS) return text;
	if (fraction !== undefined) return fraction.length >= decimals ? text : text + key;
	if (whole === '0') return `${negative ? '-' : ''}${key}`; // no leading zeros: "07" is "7"
	return text + key;
}

/** The number an entry stands for, or null if it's empty or unfinished ("", "-", "."). */
export function value(text) {
	if (!/^-?\d+(\.\d*)?$/.test(text)) return null;
	const number = Number(text);
	return Number.isFinite(number) ? number : null;
}

/** The entry for a number (e.g. to edit a value that's already there). */
export function entryOf(number, decimals) {
	if (number === null || number === undefined || !Number.isFinite(number)) return '';
	return trimZeros(number.toFixed(Math.max(0, decimals)));
}

/**
 * A number for reading, in the given language: e.g. 1234.5 -> "1,234.5" (en-US),
 * "1 234,5" (lt-LT). At most `decimals` decimals, without trailing zeros.
 */
export function formatNumber(number, locale, decimals = 2) {
	return new Intl.NumberFormat(locale, { maximumFractionDigits: Math.max(0, decimals) }).format(number);
}

/** The decimal separator people expect in `locale` ("." or ","), for the keypad's key. */
export function decimalSeparator(locale) {
	return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === 'decimal')?.value ?? '.';
}

/** An entry as it's shown while typing: the locale's decimal separator, and a real minus sign. */
export function showEntry(text, locale) {
	return text.replace('.', decimalSeparator(locale)).replace('-', '−');
}

function trimZeros(text) {
	return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

/**
 * A value typed somewhere else (e.g. on a phone, as text): the number, or why it won't
 * do. Accepts "72,5" as well as "72.5"; keeps to the value's rules (decimals, sign).
 * @param {string|number} input
 * @param {{decimals: number, signed: boolean}} rules
 * @returns {{ value: number } | { problem: string }}
 */
export function readValue(input, { decimals, signed }) {
	const text = String(input ?? '').trim().replace(/\s/g, '').replace(',', '.').replace('−', '-');
	if (!text) return { problem: 'Type a value first' };
	if (!/^-?\d+(\.\d+)?$/.test(text) || text.replace(/[-.]/g, '').length > MAX_DIGITS) return { problem: "That isn't a number" };
	const number = Number(text);
	if (number < 0 && !signed) return { problem: "It can't be negative" };
	const fraction = text.split('.')[1] ?? '';
	if (fraction.length > Math.max(0, decimals)) {
		return { problem: decimals > 0 ? `At most ${decimals} decimal${decimals === 1 ? '' : 's'}` : 'Whole numbers only' };
	}
	return { value: Object.is(number, -0) ? 0 : number };
}
