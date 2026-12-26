// A button's words, changed for a moment and put back.
//
// A .btn holds its label twice (.btn-label > .roll > two spans: the second rolls up under the pointer), so its textContent is the label
// doubled. Saving textContent and writing it back turned "Copy link" into "Copy linkCopy link", and threw the two spans away with it
// (Audit 3, MOM-103). These change the words inside each span and leave the button's own parts alone.

const parts = (btn) => { const rolls = btn.querySelectorAll('.btn-label .roll > span'); return rolls.length ? [...rolls] : [btn]; };

/** The words on the button, once */
export const labelOf = (btn) => parts(btn)[0].textContent.trim();

/** Puts new words on the button (an icon beside them stays) */
export function setLabel(btn, text) {
  for (const el of parts(btn)) {
    const words = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!words.length) { if (el.children.length && el !== btn) el.append(text); else el.textContent = text; continue; }
    words[0].textContent = text;
    words.slice(1).forEach((n) => n.remove());
  }
}

const waiting = new WeakMap();
/** Says something on the button for a moment, then its own words again. Pressed again meanwhile, it still goes back to its own words */
export function flashLabel(btn, text, ms = 1800) {
  const was = waiting.get(btn);
  clearTimeout(was?.timer);
  const own = was?.own ?? labelOf(btn);
  setLabel(btn, text);
  waiting.set(btn, { own, timer: setTimeout(() => { waiting.delete(btn); if (btn.isConnected) setLabel(btn, own); }, ms) });
}
