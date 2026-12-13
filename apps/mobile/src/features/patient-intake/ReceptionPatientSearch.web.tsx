import { Link } from 'expo-router';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { hospitalPatientId, identityLabels, lookupPatient, receptionErrorMessage, sessionNeedsRestore, type IdentifierType, type PatientSummary } from './reception-api';

const identifiers = {
  MRN: z.string().trim().min(1, 'Enter the medical record number.').max(128, 'Enter an MRN up to 128 characters.').regex(/^[^\p{Cc}]+$/u, 'Enter a valid medical record number.'),
  PATIENT_ID: z.string().trim().regex(hospitalPatientId, 'Enter the full hospital patient ID.'),
};

type SearchState =
  | { status: 'idle' | 'loading' | 'empty' | 'ambiguous' }
  | { status: 'error'; message: string }
  | { status: 'found'; patient: PatientSummary };

export function ReceptionPatientSearch({ hospitalId, onSessionChange }: {
  hospitalId: string;
  onSessionChange: () => void;
}) {
  const [identifierType, setIdentifierType] = useState<IdentifierType>('MRN');
  const [identifier, setIdentifier] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [result, setResult] = useState<SearchState>({ status: 'idle' });
  const request = useRef<AbortController | null>(null);
  const identifierLabel = identifierType === 'MRN' ? 'Medical record number (MRN)' : 'Hospital patient ID';

  useEffect(() => () => request.current?.abort(), []);

  function clearResult() {
    request.current?.abort();
    setFieldError('');
    setResult({ status: 'idle' });
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    const value = identifiers[identifierType].safeParse(identifier);
    if (!value.success) {
      setFieldError(value.error.issues[0].message);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setResult({ status: 'loading' });
    try {
      const response = await lookupPatient(hospitalId, identifierType, value.data, controller.signal);
      if (controller.signal.aborted) return;
      if (response.matchStatus === 'AMBIGUOUS') setResult({ status: 'ambiguous' });
      else if (response.matchStatus === 'CANDIDATE' && response.candidates[0]) {
        setResult({ status: 'found', patient: response.candidates[0] });
      } else setResult({ status: 'empty' });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else setResult({ status: 'error', message: receptionErrorMessage(error, 'Could not search for the patient. Try again.') });
    }
  }

  return (
    <section className="space-y-6 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-ink">Find a patient</h2>
          <p className="text-sm text-secondary">Search the selected hospital using the full patient ID or MRN.</p>
        </div>
        <Link className={secondaryButton} href="/reception/patients/new">Create patient</Link>
      </div>
      <form noValidate autoComplete="off" className="space-y-4" onSubmit={search}>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-2 text-sm font-semibold text-ink">Search by</legend>
          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink">
            <input type="radio" name="identifier-type" checked={identifierType === 'MRN'} onChange={() => {
              clearResult();
              setIdentifierType('MRN');
              setIdentifier('');
            }} /> MRN
          </label>
          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-ink">
            <input type="radio" name="identifier-type" checked={identifierType === 'PATIENT_ID'} onChange={() => {
              clearResult();
              setIdentifierType('PATIENT_ID');
              setIdentifier('');
            }} /> Patient ID
          </label>
        </fieldset>
        <div>
          <label htmlFor="patient-identifier" className="mb-1 block text-sm font-semibold text-ink">{identifierLabel}</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="patient-identifier"
              className={`min-h-12 min-w-0 flex-1 rounded-lg border bg-surface px-3 text-ink ${fieldError ? 'border-red-500' : 'border-control'}`}
              value={identifier}
              onChange={(event) => {
                clearResult();
                setIdentifier(event.target.value);
              }}
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? 'patient-identifier-error' : undefined}
            />
            <button type="submit" disabled={result.status === 'loading'} className={`${primaryButton} disabled:opacity-60`}>Search</button>
          </div>
          {fieldError && <p role="alert" id="patient-identifier-error" className="mt-2 text-sm text-secondary">{fieldError}</p>}
        </div>
      </form>

      {result.status === 'loading' && <p role="status" className="text-sm text-secondary">Searching patient records…</p>}
      {result.status === 'empty' && <p role="status" className="text-sm text-secondary">No patient found in the selected hospital. Check the identifier and try again.</p>}
      {result.status === 'ambiguous' && <p role="alert" className="text-sm text-secondary">More than one record matches this MRN. Confirm the hospital patient ID before continuing.</p>}
      {result.status === 'error' && <p role="alert" className="text-sm text-secondary">{result.message}</p>}
      {result.status === 'found' && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-subtle p-4">
          <div className="min-w-0 space-y-1 break-words">
            <h3 className="font-bold text-ink">{result.patient.displayName}</h3>
            <p className="text-sm text-secondary">MRN {result.patient.mrn} · {identityLabels[result.patient.identityStatus]}</p>
          </div>
          <Link className={primaryButton} href={{ pathname: '/reception/patients/[patientId]', params: { patientId: result.patient.id } }}>View patient details</Link>
        </div>
      )}
    </section>
  );
}
