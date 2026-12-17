
<!--
	Clock dial (as the old Troha had): a round 24-hour clock face for picking a time.
	Hours (00–23) on the outer ring, minutes on the inner ring; only every 3rd hour and
	every 15th minute is labelled, small dots mark the rest. Tap or drag on a ring: a
	dot glides there and shows the number. It can be limited to a range of times (e.g.
	the sleep time stays inside the night): what's outside it fades and can't be picked.

	Drawn in its own units: SIZE × SIZE, centred on (CENTRE, CENTRE).

	Props:
		hour, minute  the time (bindable); outside the limit, the limit's start is used
		limit         { from, until } ("HH:MM", both included, wrapping past midnight), or null
		minuteStep    minutes snap to multiples of this (e.g. 5)
-->

<script>
	import { minutesAfter, minutesOf, pad } from '../../lib/dates.js';
	import { replay } from '../../lib/motion.js';
	import Turn from '../primitives/turn.svelte';

	const SIZE = 440;
	const CENTRE = SIZE / 2;
	const FACE_R = 218;
	const HOUR_R = 178;
	const MINUTE_R = 98;
	const INNER_R = 138;
	const HOUR_DOT_R = 34;
	const MINUTE_DOT_R = 30;
	const PIP_R = 4.5;
	const IGNORE_R = 40; // taps this close to the centre pick nothing

	const HOURS = Array.from({ length: 24 }, (_, hour) => ({ value: hour, ...place(HOUR_R, hour / 24), labelled: hour % 3 === 0 }));
	const MINUTES = Array.from({ length: 60 }, (_, minute) => ({ value: minute, ...place(MINUTE_R, minute / 60), labelled: minute % 15 === 0 }));
	const MINUTE_PIPS = MINUTES.filter(({ value }) => value % 5 === 0 && value % 15 !== 0);

	let { hour = $bindable(0), minute = $bindable(0), limit = null, minuteStep = 1 } = $props();

	let svg;
	let hourDot = $state();
	let minuteDot = $state();
	let dragging = $state(null); // 'hour' or 'minute' while a finger is on it
	const angles = { hour: 0, minute: 0 }; // running angles, so the dots take the short way round

	const range = $derived(limit ? { from: minutesOf(limit.from), span: minutesAfter(minutesOf(limit.from), minutesOf(limit.until)) } : null);
	const hourAngle = $derived(turnTo('hour', (hour / 24) * 360));
	const minuteAngle = $derived(turnTo('minute', (minute / 60) * 360));

	// A time outside the limit moves to the limit's start.
	$effect.pre(() => {
		if (range && !allowed(hour * 60 + minute)) {
			hour = Math.floor(range.from / 60);
			minute = range.from % 60;
		}
	});

	function allowed(time) {
		return !range || minutesAfter(range.from, time) <= range.span;
	}

	/** The minutes that may be picked in hour `h`: the steps, plus the limit's own ends. */
	function minuteChoices(h) {
		const minutes = new Set();
		for (let m = 0; m < 60; m += minuteStep) minutes.add(m);
		if (range) {
			for (const end of [range.from, (range.from + range.span) % 1440]) {
				if (Math.floor(end / 60) === h) minutes.add(end % 60);
			}
		}
		return [...minutes].filter((m) => allowed(h * 60 + m)).sort((a, b) => a - b);
	}

	function press(event) {
		const [x, y] = toDial(event);
		const distance = Math.hypot(x - CENTRE, y - CENTRE);
		if (distance < IGNORE_R || distance > FACE_R + 10) return;
		dragging = distance > (HOUR_R + MINUTE_R) / 2 ? 'hour' : 'minute';
		svg.setPointerCapture?.(event.pointerId);
		pointAt(event);
	}

	function pointAt(event) {
		const [x, y] = toDial(event);
		const turn = (Math.atan2(x - CENTRE, CENTRE - y) / (2 * Math.PI) + 1) % 1;
		const before = [hour, minute];
		if (dragging === 'hour') {
			const h = Math.round(turn * 24) % 24;
			const choices = minuteChoices(h);
			if (!choices.length) return; // an hour outside the limit
			hour = h;
			if (!allowed(h * 60 + minute)) minute = nearest(choices, minute);
		} else {
			const choices = minuteChoices(hour);
			if (!choices.length) return;
			minute = nearest(choices, turn * 60);
		}
		if (hour !== before[0] || minute !== before[1]) replay(dragging === 'hour' ? hourDot : minuteDot, 'pop');
	}

	function release() {
		dragging = null;
	}

	function toDial(event) {
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
		return [point.x, point.y];
	}

	function turnTo(key, degrees) {
		const previous = angles[key];
		const delta = ((((degrees - previous) % 360) + 540) % 360) - 180;
		angles[key] = previous + delta;
		return angles[key];
	}

	function nearest(choices, target) {
		const distance = (m) => Math.min(Math.abs(m - target), 60 - Math.abs(m - target));
		return choices.reduce((best, m) => (distance(m) < distance(best) ? m : best));
	}

	function place(radius, turn) {
		const angle = turn * 2 * Math.PI;
		return { x: CENTRE + radius * Math.sin(angle), y: CENTRE - radius * Math.cos(angle) };
	}
</script>

<svg class="clock-dial" data-dragging={dragging || undefined} viewBox="0 0 {SIZE} {SIZE}" role="group"
	aria-label="Clock: {pad(hour)}:{pad(minute)}" bind:this={svg}
	onpointerdown={press} onpointermove={(event) => dragging && pointAt(event)} onpointerup={release} onpointercancel={release}>
	<circle class="dial-face" cx={CENTRE} cy={CENTRE} r={FACE_R} />
	<circle class="dial-inner" cx={CENTRE} cy={CENTRE} r={INNER_R} />
	{#each HOURS.filter((h) => !h.labelled) as pip (pip.value)}
		<circle class="dial-pip" data-off={!minuteChoices(pip.value).length || undefined} cx={pip.x} cy={pip.y} r={PIP_R} />
	{/each}
	{#each MINUTE_PIPS as pip (pip.value)}
		<circle class="dial-pip" data-off={!allowed(hour * 60 + pip.value) || undefined} cx={pip.x} cy={pip.y} r={PIP_R} />
	{/each}
	<Turn class="dial-minute-hand" degrees={minuteAngle} quick={Boolean(dragging)}>
		<circle class="dial-dot" bind:this={minuteDot} cx={CENTRE} cy={CENTRE - MINUTE_R} r={MINUTE_DOT_R} />
	</Turn>
	<Turn class="dial-hour-hand" degrees={hourAngle} quick={Boolean(dragging)}>
		<circle class="dial-dot" bind:this={hourDot} cx={CENTRE} cy={CENTRE - HOUR_R} r={HOUR_DOT_R} />
	</Turn>
	{#each HOURS as label (label.value)}
		<text class="dial-hour" data-shown={label.labelled || undefined} data-on={label.value === hour || undefined}
			data-off={!minuteChoices(label.value).length || undefined} x={label.x} y={label.y}>{pad(label.value)}</text>
	{/each}
	{#each MINUTES as label (label.value)}
		<text class="dial-minute" data-shown={label.labelled || undefined} data-on={label.value === minute || undefined}
			data-off={!allowed(hour * 60 + label.value) || undefined} x={label.x} y={label.y}>{pad(label.value)}</text>
	{/each}
</svg>
