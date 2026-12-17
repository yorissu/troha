
<!--
	Colour wheel (as the old Troha had, drawn like the clock dial): the palette's colours
	round a dial, like the hours on a clock face. A ring glides round to the colour
	chosen, which grows a little, and the middle of the dial shows it, big (its colour
	fading over; it never changes size). Tap or drag round the
	dial to choose.

	Drawn in its own units: SIZE × SIZE, centred on (CENTRE, CENTRE).

	Props:
		colors  the palette's colour names, in order round the dial (the first at the top)
		value   the chosen one (bindable)
-->

<script>
	import Turn from '../primitives/turn.svelte';

	const SIZE = 440;
	const CENTRE = SIZE / 2;
	const FACE_R = 218;
	const RING_R = 168;        // where the colours sit
	const SWATCH_R = 36;
	const MARK_R = 47;         // the ring round the chosen colour
	const MIDDLE_R = 96;       // the big disc in the middle
	const IGNORE_R = 40;       // taps this close to the centre choose nothing

	let { colors, value = $bindable() } = $props();

	let svg;
	let dragging = $state(false);
	let running = 0; // the mark's running angle, so it takes the short way round

	const nameOf = (color) => color.charAt(0).toUpperCase() + color.slice(1); // spoken, and shown in the middle
	const spots = $derived(colors.map((color, i) => ({ color, ...place(RING_R, i / colors.length) })));
	const angle = $derived(turnTo((Math.max(0, colors.indexOf(value)) / colors.length) * 360));

	function press(event) {
		const [x, y] = toDial(event);
		const distance = Math.hypot(x - CENTRE, y - CENTRE);
		if (distance < IGNORE_R || distance > FACE_R + 10) return;
		dragging = true;
		svg.setPointerCapture?.(event.pointerId);
		pointAt(event);
	}

	function pointAt(event) {
		const [x, y] = toDial(event);
		const turn = (Math.atan2(x - CENTRE, CENTRE - y) / (2 * Math.PI) + 1) % 1;
		const color = colors[Math.round(turn * colors.length) % colors.length];
		if (color === value) return;
		value = color;
	}

	function release() {
		dragging = false;
	}

	/** Arrow keys step round the dial. */
	function key(event) {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const i = Math.max(0, colors.indexOf(value));
		value = colors[(i + step + colors.length) % colors.length];
	}

	function toDial(event) {
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
		return [point.x, point.y];
	}

	function turnTo(degrees) {
		const delta = ((((degrees - running) % 360) + 540) % 360) - 180;
		running += delta;
		return running;
	}

	function place(radius, turn) {
		const a = turn * 2 * Math.PI;
		return { x: CENTRE + radius * Math.sin(a), y: CENTRE - radius * Math.cos(a) };
	}
</script>

<svg class="clock-dial color-wheel" data-dragging={dragging || undefined} viewBox="0 0 {SIZE} {SIZE}" role="slider"
	tabindex="0" aria-label="Colour" aria-valuetext={nameOf(value)} aria-valuemin="1" aria-valuemax={colors.length}
	aria-valuenow={colors.indexOf(value) + 1} bind:this={svg} onkeydown={key}
	onpointerdown={press} onpointermove={(event) => dragging && pointAt(event)} onpointerup={release} onpointercancel={release}>
	<circle class="dial-face" cx={CENTRE} cy={CENTRE} r={FACE_R} />
	<Turn class="wheel-hand" degrees={angle} quick={dragging}>
		<circle class="wheel-mark" cx={CENTRE} cy={CENTRE - RING_R} r={MARK_R} />
	</Turn>
	{#each spots as spot (spot.color)}
		<circle class="wheel-swatch" data-tone={spot.color} data-on={spot.color === value || undefined} cx={spot.x} cy={spot.y} r={SWATCH_R} />
	{/each}
	<circle class="wheel-middle" data-tone={value} cx={CENTRE} cy={CENTRE} r={MIDDLE_R} />
	<text class="wheel-name" data-tone={value} x={CENTRE} y={CENTRE}>{nameOf(value)}</text>
</svg>
