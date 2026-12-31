/** The app shell scrolls a panel, not the window; see the `(main)` layout. */
function pageScroller(): Element {
  return (
    document.getElementById("layout-scroll") ?? document.documentElement
  );
}

export function scrollPosition(): number {
  return pageScroller().scrollTop;
}

/** Scrolls back to `top` once the content is tall enough to reach it. */
export function restoreScroll(top: number): void {
  let frames = 0;
  const step = () => {
    const scroller = pageScroller();
    const reachable = scroller.scrollHeight - scroller.clientHeight;
    if (reachable >= top || ++frames > 120) scroller.scrollTo({ top });
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
