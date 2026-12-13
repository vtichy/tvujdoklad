export async function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      updateViaCache: 'none',
    });
    // The new worker takes over at once; this page keeps running the previous bundle.
    let controlled = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controlled) window.dispatchEvent(new Event('dock:update-ready'));
      controlled = true;
    });
    // An installed app resumes without loading a page, so look for a new version on return.
    const check = () => {
      if (!document.hidden) void registration.update().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
  } catch {
    /* The online app remains usable; offline readiness is shown separately. */
  }
}
