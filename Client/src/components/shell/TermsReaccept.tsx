'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAccount } from '../shared/AccountProvider';

type Versions = { tos: string; privacy: string };

/**
 * Asks a signed-in person to agree again when the Terms or Privacy Policy change. The server records which versions each
 * account agreed to (GET and POST /api/auth/consent), so this follows the account on every device.
 */
export default function TermsReaccept() {
  const account = useAccount();
  const [versions, setVersions] = useState<Versions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dlg = useRef<HTMLDialogElement>(null);
  const who = account ? String(account.id || account.email || '') : '';

  useEffect(() => {
    if (!who) { setVersions(null); return; }
    let live = true;
    api.auth.consent().then((c) => {
      if (live && c && c.upToDate === false && c.current?.tos && c.current?.privacy) setVersions(c.current);
    }).catch(() => { /* an older server without this: nothing to ask */ });
    return () => { live = false; };
  }, [who]);

  useEffect(() => {
    const d = dlg.current;
    if (versions && d && !d.open) d.showModal();
  }, [versions]);

  if (!versions) return null;
  const agree = async () => {
    setBusy(true); setError('');
    try {
      await api.auth.acceptConsent(versions);
      dlg.current?.close();
      setVersions(null);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      // The Terms changed again while this was open: ask about the new ones
      if (err.code === 'policy-changed') {
        const c = await api.auth.consent().catch(() => null);
        if (c?.current) setVersions(c.current);
      } else setError(err.message || 'That didn’t go through. Please try again.');
    } finally { setBusy(false); }
  };
  return (
    <dialog ref={dlg} className="acct-dialog" aria-labelledby="termsAgainTitle" onCancel={(e) => e.preventDefault()}>
      <div className="acct-card">
        <h2 id="termsAgainTitle">Please agree to our Terms</h2>
        <p className="acct-sub">Please read the updated <a href="terms" target="_blank" rel="noopener">Terms of Use</a> and the <a href="privacy" target="_blank" rel="noopener">Privacy Policy</a>, then agree to keep using Momento.</p>
        {error && <p className="acct-sub" role="alert">{error}</p>}
        <button className="btn btn-dark" type="button" onClick={agree} disabled={busy}>I agree</button>
      </div>
    </dialog>
  );
}
