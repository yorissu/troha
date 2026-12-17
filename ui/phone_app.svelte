
<!--
	The phone page's app: the one view, on its controller (a phone opened one of Troha's
	QR codes: see controllers/phone_page_controller.svelte.js).
-->

<script>
	import { onMount } from 'svelte';
	import { PhonePageController } from './controllers/phone_page_controller.svelte.js';
	import PhoneView from './views/phone_view.svelte';

	const page = new PhonePageController();
	onMount(() => page.start());
</script>

<PhoneView {page} />
