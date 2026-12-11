(() => {
  const NAMESPACE = "__RESPONSIVE_LENS_V1__";
  const MAX_DEPTH = 16;
  let enabled = false;
  let applying = false;
  let frame = 0;

  function maxScroll() {
    return document.documentElement.scrollHeight - window.innerHeight;
  }

  function scrollRatio() {
    const max = maxScroll();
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

  // ---- Structural mapping -------------------------------------------------
  // Every viewport loads the same document, so an element can be addressed by
  // a tag path (e.g. ["MAIN","SECTION","UL","LI"] + nth-of-tag index). Unlike
  // scroll ratios, that keeps the *same* content in view across breakpoints.

  function siblingIndex(element) {
    let index = 0;
    let node = element;
    while ((node = node.previousElementSibling)) {
      if (node.tagName === element.tagName) index += 1;
    }
    return index;
  }

  function pathOf(element) {
    const path = [];
    let node = element;
    let depth = 0;
    while (node && node !== document.body && node.parentElement && depth < MAX_DEPTH) {
      path.unshift({ tag: node.tagName, index: siblingIndex(node) });
      node = node.parentElement;
      depth += 1;
    }
    return path;
  }

  function elementAt(path) {
    if (!Array.isArray(path) || !path.length) return null;
    let node = document.body;
    for (const step of path) {
      if (!node || !step || typeof step.tag !== "string") return null;
      let seen = -1;
      let next = null;
      for (const child of node.children) {
        if (child.tagName !== step.tag) continue;
        seen += 1;
        if (seen === step.index) {
          next = child;
          break;
        }
      }
      if (!next) return null;
      node = next;
    }
    return node;
  }

  // Choose the element that best identifies "what content is at the top".
  //
  // Sections are too coarse: a 3-column card grid is ~3x taller at phone width
  // than at desktop width, so "30% into #features" is card 2 on desktop and
  // card 5 on a phone. The children of a grid keep their identity across a
  // reflow, so we descend into a section while the next level still has a
  // stable count and reasonable size.
  function isLandmark(node) {
    if (!node || node === document.body) return false;
    const tag = node.tagName;
    if (tag === "SECTION" || tag === "FOOTER" || tag === "HEADER" || tag === "ARTICLE" || tag === "ASIDE" || tag === "MAIN" || tag === "NAV") return true;
    return node.parentElement === document.body;
  }

  function compareInPreorder(a, b) {
    if (a === b) return 0;
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  }

  // All elements whose own box intersects the fold band (top .. top+viewH/2).
  // Using a band, not the exact fold pixel, makes the choice stable when a
  // sticky header or 1px rounding shifts things.
  function candidates(top, viewH) {
    const list = [];
    for (const node of document.body.querySelectorAll("*")) {
      const rect = node.getBoundingClientRect();
      if (rect.height < 6 || rect.width < 6) continue;
      const absoluteTop = rect.top + top;
      const absoluteBottom = absoluteTop + rect.height;
      if (absoluteTop > top + viewH * 0.4) continue; // starts well below fold
      if (absoluteBottom < top) continue;            // already above fold
      list.push({ node, rect, absoluteTop, height: rect.height });
    }
    return list;
  }

  function anchorElement() {
    const top = window.scrollY;
    const viewH = window.innerHeight;
    const all = candidates(top, viewH);

    // Inside a section, prefer the deepest element that still *contains* the
    // fold, but stop descending once a node has too many children to be stable
    // (a card grid's rows shuffle; a single card does not).
    let best = null;
    for (const c of all) {
      if (!isLandmark(c.node)) continue;
      const absTop = c.absoluteTop;
      const absBottom = absTop + c.height;
      if (absTop <= top + 1 && absBottom >= top) {
        if (!best || contains(best.node, c.node)) best = c;
      }
    }
    if (!best) {
      // Between sections: take the landmark that started nearest above the fold.
      let closest = null;
      for (const c of all) {
        if (!isLandmark(c.node)) continue;
        if (c.absoluteTop <= top && (!closest || c.absoluteTop > closest.absoluteTop)) closest = c;
      }
      best = closest;
    }
    if (!best) return null;

    // Descend into the section to the child that straddles the fold, as long as
    // that child has a small, breakpoint-stable child count.
    let current = best;
    for (let depth = 0; depth < 6; depth += 1) {
      const kids = [...current.node.children];
      if (kids.length > 24) break;
      let next = null;
      for (const kid of kids) {
        const rect = kid.getBoundingClientRect();
        if (rect.height < 6 || rect.width < 6) continue;
        const absTop = rect.top + top;
        if (absTop > top + 1) continue;
        if (absTop + rect.height < top) continue;
        // Ignore wrappers that are just the section's own padding.
        if (rect.height > current.height * 0.95) continue;
        if (!next || kid.contains(next)) next = kid;
      }
      if (!next) break;
      current = {
        node: next,
        rect: next.getBoundingClientRect(),
        absoluteTop: next.getBoundingClientRect().top + top,
        height: next.getBoundingClientRect().height
      };
    }
    return current.node;
  }

  function contains(ancestor, node) {
    return ancestor !== node && ancestor.contains(node);
  }

  function describeAnchor() {
    const element = anchorElement();
    if (!element) return null;
    const path = pathOf(element);
    if (!path.length) return null;
    const rect = element.getBoundingClientRect();
    const top = window.scrollY;
    const absoluteTop = rect.top + top;
    const height = Math.max(1, rect.height);
    // How far into the anchor we are, as a 0..1 fraction. Because the anchor is
    // now a single card/list item rather than a whole section, the same fraction
    // lands on the same content at another breakpoint.
    const fraction = Math.min(1, Math.max(0, (top - absoluteTop) / height));
    return { path, fraction: Math.round(fraction * 10000) / 10000, span: Math.round(height) };
  }

  // ---- Messaging ----------------------------------------------------------

  function onScroll() {
    if (!enabled || applying || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!enabled || applying) return;
      tellParent("scroll", { ratio: scrollRatio(), anchor: describeAnchor() });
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

  function applyRatio(ratio) {
    const max = maxScroll();
    if (max <= 0) return;
    scrollTo(Math.min(max, Math.max(0, ratio * max)));
  }

  function applyAnchor(anchor) {
    const element = elementAt(anchor.path);
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const absoluteTop = rect.top + window.scrollY;
    const sourceSpan = Number.isFinite(anchor.span) && anchor.span > 0 ? anchor.span : null;

    if (Number.isFinite(anchor.fraction)) {
      // Land the same fractional position inside the section. A section that is
      // 900px tall at 1280px wide may be 2400px at 393px; 30% into it is the
      // same content in both.
      const into = Math.min(1, Math.max(0, anchor.fraction)) * rect.height;
      scrollTo(absoluteTop + into);
      return true;
    }

    // Backwards compatibility with older offsets if they ever arrive.
    const offset = Number.isFinite(anchor.offset) ? anchor.offset : 0;
    let into = offset;
    if (sourceSpan && rect.height > 0) {
      into = (Math.max(0, Math.min(offset, sourceSpan)) / sourceSpan) * rect.height;
    }
    into = Math.max(0, Math.min(into, Math.max(0, rect.height - 1)));
    scrollTo(absoluteTop + into);
    return true;
  }

  function scrollTo(top) {
    const max = maxScroll();
    const target = Math.min(max, Math.max(0, top));
    if (max <= 0 || Math.abs(window.scrollY - target) < 2) return;
    applying = true;
    try {
      window.scrollTo({ top: target, left: 0, behavior: "instant" });
    } catch {
      window.scrollTo(0, target);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      applying = false;
    }));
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

    // Prefer the structural anchor; fall back to the scroll ratio when the
    // element cannot be found (lazy content, different document, etc.).
    if (data.anchor && applyAnchor(data.anchor)) return;

    const ratio = Number(data.ratio);
    if (Number.isFinite(ratio)) applyRatio(ratio);
  });

  // Expose the mapping for debugging from the console / devtools.
  try {
    window[NAMESPACE] = { version: 2, pathOf, elementAt, describeAnchor, maxScroll };
  } catch {
    // A page may define the property as non-writable; mapping still works.
  }
})();
