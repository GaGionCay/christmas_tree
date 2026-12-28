/** How long a lost context is given to come back before the flat tree takes over. */
export const RESTORE_WAIT_MS = 4000;

/**
 * Phones, iOS above all, take the graphics context away when memory runs short or the app is left in the
 * background, and usually hand it back. Three rebuilds by itself then, so `lost` is only called if it does
 * not, counting only time the page is on screen.
 */
export function watchContext(canvas: HTMLCanvasElement, lost: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => {
    timer = setTimeout(() => (document.hidden ? wait() : lost()), RESTORE_WAIT_MS);
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // without this it is never handed back
    clearTimeout(timer);
    wait();
  });
  canvas.addEventListener('webglcontextrestored', () => clearTimeout(timer));
}

/** Whether the 3D view can run here. The context used to find out is given straight back: iOS allows few. */
export function probeWebgl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}
