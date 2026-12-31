const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Sets `--p` on every `[data-scene]` in the page as it is scrolled, and returns a cleanup.
 * A scene starts when its picture is well inside the screen and takes over half a screen of
 * scrolling. It then follows softly, so one quick turn of the wheel never makes it jump.
 */
export function followScroll(host: HTMLElement): () => void {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const scenes = [...host.querySelectorAll<HTMLElement>('[data-scene]')];
  const watched = scenes.map((el) =>
    el.dataset['watch'] ? el.querySelector(el.dataset['watch'])! : el,
  );
  const shown: (number | null)[] = scenes.map(() => null);
  let frame = 0;
  let last = 0;

  const draw = (now: number) => {
    frame = 0;
    const view = window.innerHeight;
    const left = document.documentElement.scrollHeight - view - window.scrollY;
    const step = 1 - Math.exp(-Math.min(64, now - last || 16) / 320);
    last = now;
    const sizes = watched.map((el) => el.getBoundingClientRect());
    let moving = false;
    scenes.forEach((el, i) => {
      const { top, height } = sizes[i];
      if (el.dataset['scene'] === 'hero') {
        el.style.setProperty('--p', String(still?.matches ? 0 : clamp(-top / height)));
        return;
      }
      const middle = top + height / 2;
      const end = Math.max(view * 0.32, middle - left);
      const start = Math.max(view * 0.88, end + view * 0.25);
      const goal = still?.matches ? 1 : clamp((start - middle) / (start - end));
      const previous = shown[i];
      let p = previous === null || still?.matches ? goal : previous + (goal - previous) * step;
      if (Math.abs(goal - p) < 0.001) p = goal;
      else moving = true;
      if (p !== previous) el.style.setProperty('--p', p.toFixed(4));
      shown[i] = p;
    });
    if (moving) frame = requestAnimationFrame(draw);
  };

  const queue = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  host.addEventListener('load', queue, true);
  still?.addEventListener('change', queue);
  queue();

  return () => {
    window.removeEventListener('scroll', queue);
    window.removeEventListener('resize', queue);
    host.removeEventListener('load', queue, true);
    still?.removeEventListener('change', queue);
    cancelAnimationFrame(frame);
  };
}
