import { Link } from 'expo-router';
import { toDataURL } from 'qrcode';
import { useEffect, useRef, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { getAdmission, issueWristband, reprintWristband, type AdmissionDetail } from './admissions-api';
import { BedHistory, BedTransfer } from './LifecycleViews.web';
import { hospitalPatientId, ReceptionApiError, sessionNeedsRestore } from './reception-api';

const errors: Record<string, string> = {
  ACTIVE_WRISTBAND_EXISTS: 'A wristband is already recorded. Refresh the admission.',
  WRISTBAND_CHANGED: 'The wristband has changed. Refresh the admission.',
  BAND_EXPIRED_OR_REVOKED: 'Refresh the admission and replace the expired wristband.',
  WRISTBAND_KEY_CHANGED: 'The wristband can be printed after replacement.',
  WRISTBANDS_UNCONFIGURED: 'Wristband printing is not configured.',
  ADMISSION_CLOSED: 'This admission is no longer eligible for wristband printing.',
};

export function AdmissionDetails({ hospitalId, hospitalName, admissionId, onSessionChange }: {
  hospitalId: string;
  hospitalName: string;
  admissionId?: string;
  onSessionChange: () => void;
}) {
  const [view, setView] = useState<AdmissionDetail | 'missing' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [qr, setQr] = useState('');
  const operation = useRef<AbortController | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const printFrame = useRef<HTMLIFrameElement | null>(null);
  const validId = admissionId && hospitalPatientId.test(admissionId) ? admissionId : null;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    getAdmission(hospitalId, validId, controller.signal).then((admission) => {
      if (!controller.signal.aborted) setView(admission);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setView(error instanceof ReceptionApiError && error.status === 404 ? 'missing' : 'error');
    });
    return () => controller.abort();
  }, [hospitalId, validId, onSessionChange, attempt]);

  useEffect(() => () => {
    operation.current?.abort();
    printFrame.current?.remove();
  }, []);

  function refresh(nextNotice = '') {
    setQr('');
    setMessage('');
    setConfirmReplace(false);
    setView(null);
    setNotice(nextNotice);
    setAttempt((current) => current + 1);
  }

  async function prepare(mode: 'issue' | 'reprint' | 'replace') {
    if (!view || typeof view === 'string' || operation.current) return;
    const existing = view.wristband?.id;
    if (mode !== 'issue' && !existing) return;
    const controller = new AbortController();
    operation.current = controller;
    setPending(true);
    setMessage('');
    setQr('');
    setConfirmReplace(false);
    try {
      const band = mode === 'reprint' && existing
        ? await reprintWristband(hospitalId, view.id, existing, controller.signal)
        : await issueWristband(hospitalId, view.id, controller.signal, mode === 'replace' ? existing : undefined);
      if (controller.signal.aborted) return;
      setView({ ...view, wristband: { id: band.id, expiresAt: band.expiresAt, expired: false } });
      const image = await toDataURL(band.qrPayload, { errorCorrectionLevel: 'M', margin: 4, width: 256 });
      if (!controller.signal.aborted) setQr(image);
    } catch (error) {
      if (!controller.signal.aborted) {
        if (sessionNeedsRestore(error)) onSessionChange();
        else {
          const code = error instanceof ReceptionApiError ? error.code : undefined;
          setMessage((code && errors[code]) || 'Could not prepare the wristband. Refresh the admission and try again.');
        }
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  async function print() {
    if (!preview.current || !view || typeof view === 'string' || !view.wristband) return;
    if (new Date(view.wristband.expiresAt).getTime() <= Date.now()) {
      setQr('');
      setView({ ...view, wristband: { ...view.wristband, expired: true } });
      setMessage('Replace the expired wristband before printing.');
      return;
    }
    printFrame.current?.remove();
    const frame = document.createElement('iframe');
    frame.title = 'Admission wristband print';
    frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;border:0;pointer-events:none';
    document.body.append(frame);
    printFrame.current = frame;
    try {
      const page = frame.contentDocument;
      const windowToPrint = frame.contentWindow;
      if (!page || !windowToPrint) throw new Error('Print document unavailable.');
      page.title = 'Admission wristband';
      const style = page.createElement('style');
      style.textContent = `
        @page { margin: 5mm; }
        body { margin: 0; color: #000; background: #fff; font: 10pt sans-serif; }
        .wristband { box-sizing: border-box; width: 98mm; max-width: 100%; border: 1px solid #000;
          padding: 2mm 3mm; display: flex; gap: 2mm; align-items: center; break-inside: avoid; }
        .wristband img { width: 26mm; height: 26mm; }
        .wristband p { margin: 0 0 1mm; overflow-wrap: anywhere; }
      `;
      page.head.append(style);
      page.body.append(preview.current.cloneNode(true));
      await Promise.all(Array.from(page.images, (image) => image.decode()));
      if (!frame.isConnected) return;
      windowToPrint.addEventListener('afterprint', () => frame.remove(), { once: true });
      windowToPrint.print();
    } catch {
      frame.remove();
      setMessage('Could not open the print dialog.');
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <Link className={secondaryButton} href="/reception/admissions">Back to active admissions</Link>
      <h2 className="text-2xl font-bold text-ink">Admission details</h2>
      {notice && <p role="status" className="text-sm text-secondary">{notice}</p>}
      {!validId || view === 'missing' ? (
        <p role="status" className="text-sm text-secondary">Admission not found in the selected hospital.</p>
      ) : view === 'error' ? (
        <p role="alert" className="text-sm text-secondary">Could not load admission details.</p>
      ) : view ? (
        <>
          <div className="space-y-1">
            <h3 className="font-semibold text-ink">{view.patientName}</h3>
            <p className="text-sm text-secondary">MRN {view.mrn} · {view.status === 'DISCHARGE_PENDING' ? 'Discharge pending' : view.status[0] + view.status.slice(1).toLowerCase()}</p>
            <p className="text-sm text-secondary">{[view.wardName, view.bedLabel].filter(Boolean).join(' · ') || 'No current bed assignment'}</p>
            {view.dischargedAt && <p className="text-sm text-secondary">Discharged {new Date(view.dischargedAt).toLocaleString()}</p>}
            <p className="break-words text-sm text-secondary">Admission ID {view.id}</p>
            <Link className={secondaryButton} href={{ pathname: '/reception/patients/[patientId]', params: { patientId: view.patientId } }}>Patient details and visits</Link>
          </div>
          {(view.status === 'ACTIVE' || view.status === 'DISCHARGE_PENDING') && view.bedId && <BedTransfer
            admission={view} hospitalId={hospitalId} onSessionChange={onSessionChange} onTransferred={() => refresh('Bed transfer saved.')}
          />}
          <BedHistory admissionId={view.id} hospitalId={hospitalId} onSessionChange={onSessionChange} />
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="font-bold text-ink">Admission wristband</h3>
            {view.status === 'ACTIVE' || view.status === 'DISCHARGE_PENDING' ? (
              <>
                {view.wristband && (
                  <p className="text-sm text-secondary">
                    {view.wristband.expired ? 'Expired' : 'Expires'} <time dateTime={view.wristband.expiresAt}>{new Date(view.wristband.expiresAt).toLocaleString()}</time>
                  </p>
                )}
                {confirmReplace ? (
                  <div className="space-y-2">
                    <p className="text-sm text-secondary">Replacing the wristband deactivates the previous QR code.</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={primaryButton} type="button" disabled={pending} onClick={() => { void prepare('replace'); }}>Confirm replacement</button>
                      <button className={secondaryButton} type="button" onClick={() => setConfirmReplace(false)}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {!view.wristband && <button className={primaryButton} type="button" disabled={pending} onClick={() => { void prepare('issue'); }}>Generate wristband</button>}
                    {view.wristband && !view.wristband.expired && !qr && <button className={primaryButton} type="button" disabled={pending} onClick={() => { void prepare('reprint'); }}>Prepare reprint</button>}
                    {view.wristband && <button className={secondaryButton} type="button" disabled={pending} onClick={() => setConfirmReplace(true)}>Replace wristband</button>}
                    {qr && <button className={primaryButton} type="button" onClick={() => { void print(); }}>Print wristband</button>}
                  </div>
                )}
                {qr && <div ref={preview} data-wristband-preview className="wristband flex flex-wrap items-center gap-3 rounded-lg border border-border bg-white p-3 text-black">
                  <img src={qr} alt="Admission wristband QR code" width={110} height={110} />
                  <div className="min-w-0 break-words text-sm">
                    <p>{hospitalName}</p>
                    <p><strong>{view.patientName}</strong></p>
                    <p>MRN {view.mrn}</p>
                    <p>{view.encounterNumber}</p>
                  </div>
                </div>}
                {pending && <p role="status" className="text-sm text-secondary">Preparing wristband…</p>}
              </>
            ) : <p className="text-sm text-secondary">This admission is closed.</p>}
          </div>
        </>
      ) : <p role="status" className="text-sm text-secondary">Loading admission details…</p>}
      {message && <p role="alert" className="text-sm text-secondary">{message}</p>}
      {validId && <button className={secondaryButton} type="button" disabled={pending} onClick={() => refresh()}>Refresh admission</button>}
    </section>
  );
}
