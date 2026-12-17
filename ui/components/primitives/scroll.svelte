
<!--
	Scroll: a region that scrolls up and down (never sideways) when what's in it doesn't fit.

	Props:
		grow   takes the room its parent stack leaves
		class  the classes of the component built on it (never from a view)
-->

<script>
	let { grow = false, class: className = '', children, ...rest } = $props();
</script>

<div class="scroll {className}" data-axis="y" data-grow={grow || undefined} {...rest}>
	{@render children?.()}
</div>
