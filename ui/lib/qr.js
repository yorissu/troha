
/**
 * QR codes (a goal's link, to scan with a phone). Wraps qrcode-generator,
 * so the rest of the UI only ever gets a square grid of dark and light modules.
 */

import qrcode from 'qrcode-generator';

/**
 * The QR code for `text`: { size, dark: (row, column) => boolean }. The version (size)
 * is the smallest that fits; error correction 'M' (a smudge or glare still scans).
 */
function qrMatrix(text) {
	const code = qrcode(0, 'M');
	// As UTF-8 bytes (the library takes each character's low byte: one character per byte here).
	const bytes = new TextEncoder().encode(text);
	code.addData(String.fromCharCode(...bytes), 'Byte');
	code.make();
	const size = code.getModuleCount();
	return { size, dark: (row, column) => code.isDark(row, column) };
}

/** How round a module's free corners are (0.5: a lone module is a dot), and the fillets in its inner corners. */
const ROUND = 0.5;
const FILLET = 0.3;

/**
 * The dark modules as one SVG path, in module units, drawn smooth: runs of modules
 * join into lines with round ends (a corner is rounded where nothing dark touches it
 * on either side), and inner corners get a small fillet, so the code reads as flowing
 * strokes. Every module still fills its whole square where it meets another, and its
 * centre always: scanners read it as the square grid it is. { size, d }; null if
 * `text` is too long for any QR code.
 */
export function qrPath(text) {
	let matrix;
	try {
		matrix = qrMatrix(text);
	} catch {
		return null; // "code length overflow": more than the biggest QR code holds
	}
	const { size } = matrix;
	const dark = (row, column) => row >= 0 && column >= 0 && row < size && column < size && matrix.dark(row, column);
	const n = (value) => Number(value.toFixed(3));
	let d = '';
	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const up = dark(y - 1, x);
			const down = dark(y + 1, x);
			const left = dark(y, x - 1);
			const right = dark(y, x + 1);
			if (dark(y, x)) {
				const tl = !up && !left ? ROUND : 0;
				const tr = !up && !right ? ROUND : 0;
				const br = !down && !right ? ROUND : 0;
				const bl = !down && !left ? ROUND : 0;
				const arc = (r, dx, dy) => (r ? `a${r} ${r} 0 0 1 ${n(dx)} ${n(dy)}` : '');
				d += `M${n(x + tl)} ${y}H${n(x + 1 - tr)}${arc(tr, tr, tr)}V${n(y + 1 - br)}${arc(br, -br, br)}`
					+ `H${n(x + bl)}${arc(bl, -bl, -bl)}V${n(y + tl)}${arc(tl, tl, -tl)}z`;
			} else {
				// A light module with dark on two sides and between them: a fillet in that corner.
				const f = FILLET;
				if (up && left && dark(y - 1, x - 1)) d += `M${x} ${y}h${f}a${f} ${f} 0 0 0 ${-f} ${f}z`;
				if (up && right && dark(y - 1, x + 1)) d += `M${x + 1} ${y}v${f}a${f} ${f} 0 0 0 ${-f} ${-f}z`;
				if (down && right && dark(y + 1, x + 1)) d += `M${x + 1} ${y + 1}h${-f}a${f} ${f} 0 0 0 ${f} ${-f}z`;
				if (down && left && dark(y + 1, x - 1)) d += `M${x} ${y + 1}v${-f}a${f} ${f} 0 0 0 ${f} ${f}z`;
			}
		}
	}
	return { size, d };
}
