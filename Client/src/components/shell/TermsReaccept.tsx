'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAccount } from '../shared/AccountProvider';

const KEY = 'momento-terms-ok:';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window: it asks again next time */ } };

/**
 * Asks a signed-in person to agree again when the Terms change. This browser remembers which version each account
 * agreed to; the first time it sees an account it takes the current version as agreed (they agreed when they signed up).
 * The server doesn't record this yet (BACKEND-REQUESTS.md), so it only covers this browser.
 */
export default function TermsReaccept() {
  const account = useAccount();
  const [version, setVersion] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const who = account ? String(account.id || account.email || '') : '';

  useEffect(() => {
    if (!who) return;
    let live = true;
    api.config().then((c) => {
      const v = typeof c.termsVersion === 'string' ? c.termsVersion : null;
      if (!live || !v) return;
      const saved = read(KEY + who);
      if (!saved) write(KEY + who, v);
      else if (saved !== v) setVersion(v);
    }).catch(() => {});
    return () => { live = false; };
  }, [who]);

  useEffect(() => {
    const d = dlg.current;
    if (version && d && !d.open) d.showModal();
  }, [version]);

  if (!version) return null;
  const agree = () => { write(KEY + who, version); dlg.current?.close(); setVersion(null); };
  return (
    <dialog ref={dlg} className="acct-dialog" aria-labelledby="termsAgainTitle" onCancel={(e) => e.preventDefault()}>
      <div className="acct-card">
        <h2 id="termsAgainTitle">Our Terms have changed</h2>
        <p className="acct-sub">Please read the updated <a href="terms" target="_blank" rel="noopener">Terms of Use</a> and the <a href="privacy" target="_blank" rel="noopener">Privacy Policy</a>, then agree to keep using Momento.</p>
        <button className="btn btn-dark" type="button" onClick={agree}>I agree</button>
      </div>
    </dialog>
  );
}
