
/**
 * Troha's UI: a board of goals and what they take, for a wall-mounted touchscreen or any desktop.
 *
 *   style/theme.css   the whole look: colours, sizes, animations (the only style file)
 *   components/       building blocks, each built on the ones below it:
 *                       primitives/  rectangle, text, icon, dot, stack, grid, scroll, layer
 *                       controls/    button, key, swatch, text input, label (on primitives)
 *                       composites/  keypad, sheet, toast, keyboard, choice row… (on controls)
 *                       widgets/     PIN pad, number entry, date and time pickers… (on composites)
 *                       sections/    whole parts of a screen: sidebar, editors… (on widgets)
 *   lib/              plain helpers anything may use (dates, numbers, taps, censoring)
 *   views/            whole screens, put together from components (no styles of their own)
 *   controllers/      the state and what taps do; they talk to the core (core/src/)
 *   app.svelte        the stage, and which view is on it
 *
 * Imports only go down this list (npm run check:layers): lib, primitives, controls,
 * composites, widgets, sections, views, app; controllers beside them, used only by the app.
 */

import { mount } from 'svelte';
import './style/theme.css';
import { guardTaps } from './lib/taps.js';
import App from './app.svelte';

// One touch, one tap (first, so extra clicks reach nobody); and taps at a button's edge count.
guardTaps(document);
mount(App, { target: document.body });
