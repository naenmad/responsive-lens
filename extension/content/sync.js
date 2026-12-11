(() => {
  const NAMESPACE = "__RESPONSIVE_LENS_V1__";
  let enabled = false;
  let applying = false;
  let frame = 0;

  function scrollRatio() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return 0;
    return Math.min(1, Math.max(0, window.scrollY / max));
  }

  function tellParent(action, payload) {
    try {
      window.parent.postMessage({ type: NAMESPACE, action, ...payload }, "*");
    } catch {
      // The frame may be detached.
    }
  }

  function onScroll() {
    if (!enabled || applying || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!enabled || applying) return;
      tellParent("scroll", { ratio: scrollRatio() });
    });
  }

  function parentLooksLikeExtension() {
    try {
      const origins = window.location.ancestorOrigins;
      if (!origins || !origins.length) return true;
      return [...origins].some((origin) => /^[a-z-]+-extension:\/\//.test(origin));
    } catch {
      return true;
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });

  if (window.parent !== window && parentLooksLikeExtension()) {
    tellParent("hello", {});
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.type !== NAMESPACE) return;

    if (data.action === "enable") {
      enabled = true;
      return;
    }

    if (data.action === "disable") {
      enabled = false;
      return;
    }

    if (data.action !== "scroll" || !enabled) return;

    const ratio = Number(data.ratio);
    if (!Number.isFinite(ratio)) return;

    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return;

    const target = Math.min(max, Math.max(0, ratio * max));
    if (Math.abs(window.scrollY - target) < 2) return;

    applying = true;
    try {
      window.scrollTo({ top: target, left: 0, behavior: "instant" });
    } catch {
      window.scrollTo(0, target);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      applying = false;
    }));
  });
})();
