<script lang="ts">
	// Runway lights behind the home page's try-it: rows of edge and centre lights from far to near, one stretch
	// per check (far = first). A stretch glows green when its check passes, amber when it fails, and dims while
	// nothing is scored. When the flight plan passes, a blue sweep runs down the runway.
	import type { CheckView, TryState } from '$lib/preflight';

	let { checks, tryState }: { checks: CheckView[]; tryState: TryState } = $props();

	let canvas: HTMLCanvasElement | undefined = $state();

	$effect(() => {
		const cv = canvas;
		if (!cv) return;
		const g = cv.getContext('2d');
		if (!g) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const size = () => {
			const d = devicePixelRatio || 1;
			cv.width = cv.clientWidth * d;
			cv.height = cv.clientHeight * d;
			g.setTransform(d, 0, 0, d, 0, 0);
		};
		const ro = new ResizeObserver(size);
		ro.observe(cv);
		const move = (e: PointerEvent) => {
			mx = e.clientX / innerWidth - 0.5;
			my = e.clientY / innerHeight - 0.5;
		};
		addEventListener('pointermove', move);

		const dot = (x: number, y: number, r: number, c: string, a: number) => {
			g.fillStyle = `rgba(${c},${a * 0.25})`;
			g.beginPath();
			g.arc(x, y, r * 3.2, 0, 7);
			g.fill();
			g.fillStyle = `rgba(${c},${a})`;
			g.beginPath();
			g.arc(x, y, r, 0, 7);
			g.fill();
		};
		const GOOD = '94,230,160';
		const AMBER = '242,184,75';
		const BLUE = '95,212,240';
		const ROWS = 46;
		let lit: number[] = []; // eased light level per check: -1 fail, 0 off, 1 pass
		let mx = 0;
		let my = 0;
		let sweep = 0;
		let wasDone = false;
		let t0 = 0;
		let raf = 0;

		const frame = (t: number) => {
			const W = cv.clientWidth;
			const H = cv.clientHeight;
			const dt = Math.min(0.05, (t - t0) / 1000 || 0);
			t0 = t;
			const n = checks.length;
			const target = checks.map((c) => (tryState === 'empty' ? 0 : c.passed ? 1 : -1));
			lit = target.map((v, i) =>
				still ? v : (lit[i] ?? 0) + (v - (lit[i] ?? 0)) * Math.min(1, dt * 4)
			);
			const done = tryState === 'done';
			if (done && !wasDone && !still) sweep = 1;
			wasDone = done;
			sweep = Math.max(0, sweep - dt * 0.6);

			g.clearRect(0, 0, W, H);
			const vx = W / 2 + mx * 60; // the vanishing point leans toward the mouse
			const vy = H * 0.3 + my * 24;
			for (let k = 0; k < ROWS; k++) {
				const z = k / ROWS; // 0 near, 1 far
				const p = Math.pow(1 - z, 2.2);
				const y = vy + (H - vy) * p;
				const half = W * 0.48 * p + 3;
				const lv = n ? lit[n - 1 - Math.min(n - 1, Math.floor(z * n))] : 0;
				const a = Math.abs(lv);
				let col = lv > 0 ? GOOD : AMBER;
				let alpha = 0.18 + a * 0.8;
				if (sweep > 0 && Math.abs(z - (1 - sweep)) < 0.06) {
					col = BLUE;
					alpha = 1;
				}
				const blink = still ? 1 : 0.85 + 0.15 * Math.sin(t / 300 + k);
				const r = 1 + p * 4;
				for (const sx of [-1, 1]) dot(vx + sx * half, y, r, col, alpha * blink);
				if (k % 2 === 0) dot(vx, y, r * 0.7, BLUE, (0.22 + a * 0.6) * blink);
				if (k % 5 === 0)
					for (const sx of [-1, 1])
						for (let j = 1; j < 4; j++)
							dot(vx + sx * (half + j * (8 + 26 * p)), y, r * 0.8, col, alpha * 0.6 * blink);
			}
			raf = requestAnimationFrame(frame);
		};
		size();
		raf = requestAnimationFrame(frame);
		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
			removeEventListener('pointermove', move);
		};
	});
</script>

<canvas
	bind:this={canvas}
	aria-hidden="true"
	class="runway pointer-events-none absolute inset-0 -z-10 size-full"
></canvas>

<style>
	.runway {
		mask-image: linear-gradient(to bottom, transparent, black 20%, black 80%, transparent);
	}
</style>
