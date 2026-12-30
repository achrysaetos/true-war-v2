/** Keeps the screen of a phone lit while nobody touches it. Where the browser does not allow that, nothing happens. */
export function keepAwake() {
  let wanted = false;
  let lock: WakeLockSentinel | undefined;
  const settle = async () => {
    if (!wanted) return void lock?.release().catch(() => {});
    if (document.hidden || (lock && !lock.released)) return;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (wanted && (!lock || lock.released)) lock = got;
      else await got.release();
    } catch {
      // A page inside another may not ask, and a phone low on power says no.
    }
  };
  // The browser lets go whenever the page is hidden.
  document.addEventListener("visibilitychange", settle);
  return {
    keep(on: boolean) {
      wanted = on;
      void settle();
    },
    release() {
      document.removeEventListener("visibilitychange", settle);
      wanted = false;
      void settle();
    },
  };
}
