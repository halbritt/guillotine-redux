// One popup outside the scrolling card rows. Keep private details out of the
// DOM until requested and remove them whenever the table changes hands.
export function createTooltips(popup) {
  const tips = new WeakMap();
  let anchor, timer, leaving, held;
  let enabled = true;
  let keyboard = false;

  function clear() {
    const visible = !popup.hidden;
    clearTimeout(timer);
    clearTimeout(leaving);
    if (anchor && visible) {
      const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== popup.id);
      if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' '));
      else anchor.removeAttribute('aria-describedby');
    }
    anchor = null;
    popup.hidden = true;
    popup.replaceChildren();
    return visible;
  }

  function position() {
    const box = anchor.getBoundingClientRect();
    const { width, height } = popup.getBoundingClientRect();
    const pad = 8;
    const clamp = (n, max) => Math.max(pad, Math.min(n, max - pad));
    let x = box.left + (box.width - width) / 2;
    let y = box.top - height - pad;
    if (y < pad) {
      if (box.bottom + height + 2 * pad <= innerHeight) y = box.bottom + pad;
      else {
        // Tall cards on shallow displays leave more room alongside.
        x = box.left > innerWidth - box.right ? box.left - width - pad : box.right + pad;
        y = box.top + (box.height - height) / 2;
      }
    }
    popup.style.left = Math.round(clamp(x, document.documentElement.clientWidth - width)) + 'px';
    popup.style.top = Math.round(clamp(y, innerHeight - height)) + 'px';
  }

  function schedule(el, delay, touch = false) {
    clear();
    const tip = tips.get(el);
    if (!tip || (!touch && (!enabled || tip.holdOnly))) return;
    anchor = el;
    timer = setTimeout(() => {
      if (!el.isConnected || el.closest('[inert], [hidden]') || !el.getClientRects().length) return clear();
      // A long press is never a tap, even with hints switched off.
      if (touch) held = el;
      if (!enabled) return clear();
      // Focus can scroll a card into view. If the player scrolled away
      // during the delay, a floating hint would cover unrelated controls.
      if (keyboard && !touch) {
        const box = el.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (!el.contains(hit)) return clear();
      }
      const { label, title, text, detail } = tip.read();
      for (const [style, content] of Object.entries({ label, title, text, detail })) {
        if (!content) continue;
        const line = document.createElement('span');
        line.className = 'tip-' + style;
        line.textContent = content;
        popup.append(line);
      }
      popup.hidden = false;
      popup.scrollTop = 0;
      position();
      const ids = el.getAttribute('aria-describedby');
      el.setAttribute('aria-describedby', ids ? ids + ' ' + popup.id : popup.id);
    }, delay);
  }

  // The grace period lets a reader move the pointer onto the tip itself.
  function leave() {
    if (popup.hidden) clear();
    else leaving = setTimeout(clear, 160);
  }
  popup.addEventListener('pointerenter', () => clearTimeout(leaving));
  popup.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leave(); });
  // A render can dispatch pointerover beneath a stationary mouse. Only
  // actual pointer movement can take the tip back from keyboard navigation.
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || e.buttons) return;
    const el = e.target.closest('button');
    if (!tips.has(el)) return;
    keyboard = false;
    if (anchor === el) clearTimeout(leaving);
    else schedule(el, 400);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'touch' && !keyboard && anchor?.contains(e.target) && !anchor.contains(e.relatedTarget)) leave();
  });
  document.addEventListener('keydown', () => { keyboard = true; }, true);
  document.addEventListener('focusin', e => {
    if (keyboard && tips.has(e.target)) schedule(e.target, 250);
  });
  document.addEventListener('focusout', e => { if (anchor === e.target) clear(); });
  document.addEventListener('pointerdown', e => {
    keyboard = false;
    held = null;
    if (popup.contains(e.target)) return;
    clear();
    const el = e.target.closest('button');
    // Cards have their own long-press inspector with the same details.
    if (e.pointerType === 'touch' && el && !el.classList.contains('card')) schedule(el, 550, true);
  }, true);
  document.addEventListener('pointerup', () => clearTimeout(timer), true);
  document.addEventListener('pointercancel', clear, true);
  document.addEventListener('click', e => {
    if (held && held.contains(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      held = null;
    } else if (!popup.contains(e.target)) clear();
  }, true);
  document.addEventListener('scroll', e => {
    if (e.target !== popup && !(keyboard && popup.hidden)) clear();
  }, true);
  window.addEventListener('resize', clear);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  return {
    bind(el, info, { holdOnly = false } = {}) {
      tips.set(el, { read: typeof info === 'function' ? info : () => info, holdOnly });
      return el;
    },
    setEnabled(value) { enabled = value; clear(); },
    clear,
  };
}
