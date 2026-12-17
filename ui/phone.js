
/**
 * The phone page: what a phone shows after scanning one of Troha's QR codes. Troha's hub
 * (core/src/hub.rs) serves it, on the home network; it's built from the same components
 * and style as the board (see main.js), at a phone's size, with the phone's own keyboard.
 */

import { mount } from 'svelte';
import './style/theme.css';
import PhoneApp from './phone_app.svelte';

mount(PhoneApp, { target: document.body });
