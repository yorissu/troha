
<!--
	Board layout: the sidebar, and the page beside it (or, in a narrow or portrait
	window, the sidebar as a bar along the top and the page under it). The page scrolls
	on its own when it doesn't fit.

	Snippets:
		sidebar, page
-->

<script>
	let { sidebar, page } = $props();
</script>

<div class="board">
	{@render sidebar()}
	<div class="board-page">{@render page()}</div>
</div>
