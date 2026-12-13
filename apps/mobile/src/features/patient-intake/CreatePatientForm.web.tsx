import { Link } from 'expo-router';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { type DuplicateCandidate, type RegisteredPatient, ReceptionApiError, receptionErrorMessage, registerPatient, sessionNeedsRestore } from './reception-api';

const nameSchema = z.string().max(100, 'Use up to 100 characters.').regex(/^[^\p{Cc}]+$/u, 'Enter a valid name.');
const formSchema = z.object({
  givenName: nameSchema,
  familyName: nameSchema.optional(),
  dateOfBirth: z.iso.date().refine(
    (date) => !date.startsWith('0000') && date <= new Date().toISOString().slice(0, 10),
    'Enter a date on or before today.',
  ).optional(),
  birthDateEstimated: z.boolean(),
  sexAtBirth: z.enum(['FEMALE', 'MALE', 'INTERSEX', 'UNSPECIFIED']).optional(),
  phone: z.string().regex(/^\+[1-9]\d{1,14}$/, 'Enter a phone number with its country code.').optional(),
  email: z.string().max(254).email('Enter a valid email address.').optional(),
}).refine((form) => !form.birthDateEstimated || Boolean(form.dateOfBirth), {
  path: ['dateOfBirth'],
  message: 'Enter the estimated date of birth.',
});

type Errors = Partial<Record<keyof z.infer<typeof formSchema>, string[]>>;
type RegistrationState =
  | { status: 'idle' | 'saving' }
  | { status: 'error'; message: string }
  | { status: 'duplicate'; candidates: DuplicateCandidate[]; moreCandidates: boolean }
  | { status: 'created'; patient: RegisteredPatient };

export function CreatePatientForm({ hospitalId, onSessionChange }: {
  hospitalId: string;
  onSessionChange: () => void;
}) {
  const [state, setState] = useState<RegistrationState>({ status: 'idle' });
  const [errors, setErrors] = useState<Errors>({});
  const request = useRef<AbortController | null>(null);
  const submission = useRef<{ payload: string; key: string } | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || state.status === 'created') return;
    const fields = new FormData(event.currentTarget);
    const text = (field: string) => String(fields.get(field) ?? '').trim() || undefined;
    const parsed = formSchema.safeParse({
      givenName: text('givenName'),
      familyName: text('familyName'),
      dateOfBirth: text('dateOfBirth'),
      birthDateEstimated: fields.has('birthDateEstimated'),
      sexAtBirth: text('sexAtBirth'),
      phone: text('phone'),
      email: text('email')?.toLowerCase(),
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      if (!text('givenName')) fieldErrors.givenName = ['Enter the patient’s given name.'];
      setErrors(fieldErrors);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setErrors({});
    setState({ status: 'saving' });
    try {
      const payload = JSON.stringify(parsed.data);
      if (submission.current?.payload !== payload) {
        submission.current = { payload, key: globalThis.crypto.randomUUID() };
      }
      const patient = await registerPatient(hospitalId, parsed.data, submission.current.key, controller.signal);
      if (!controller.signal.aborted) setState({ status: 'created', patient });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else if (error instanceof ReceptionApiError && error.code === 'POSSIBLE_DUPLICATE' && error.details) {
        setState({ status: 'duplicate', ...error.details });
      } else if (error instanceof ReceptionApiError && error.code === 'IDEMPOTENCY_CONFLICT') {
        setState({ status: 'error', message: 'This registration could not be retried. Search for the patient before submitting again.' });
      } else {
        setState({
          status: 'error',
          message: receptionErrorMessage(error, 'Could not save the patient. Try again with the same details.'),
        });
      }
    } finally {
      request.current = null;
    }
  }

  return (
    <section className="space-y-5 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <Link replace href="/reception/register" className={secondaryButton}>Back to patient search</Link>
      <h2 className="text-2xl font-bold text-ink">Create patient</h2>
      {state.status === 'created' ? (
        <div className="space-y-4">
          <div role="status" className="space-y-1 rounded-xl bg-accent p-4 text-on-accent">
            <p className="font-semibold">Patient registered</p>
            <p className="break-words text-sm">Hospital patient ID {state.patient.id}</p>
            <p className="text-sm">MRN {state.patient.mrn}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={{ pathname: '/reception/admissions', params: { patientId: state.patient.id } }} className={primaryButton}>Continue to admission</Link>
            <Link href={{ pathname: '/reception/patients/[patientId]', params: { patientId: state.patient.id } }} className={secondaryButton}>View patient details</Link>
          </div>
        </div>
      ) : (
        <form noValidate autoComplete="off" onSubmit={submit} onChange={() => {
          if (state.status !== 'idle') setState({ status: 'idle' });
          setErrors({});
        }}>
          <fieldset disabled={state.status === 'saving'} className="space-y-4 disabled:opacity-60">
            <div className="grid gap-4 sm:grid-cols-2">
              <RegistrationInput name="givenName" label="Given name" maxLength={100} error={errors.givenName?.[0]} />
              <RegistrationInput name="familyName" label="Family name (optional)" maxLength={100} error={errors.familyName?.[0]} />
              <div className="space-y-2">
                <RegistrationInput name="dateOfBirth" label="Date of birth (optional)" type="date" error={errors.dateOfBirth?.[0]} />
                <label className="flex items-center gap-2 text-sm text-secondary">
                  <input name="birthDateEstimated" type="checkbox" /> Date of birth is estimated
                </label>
              </div>
              <div>
                <label htmlFor="sexAtBirth" className="mb-1 block text-sm font-semibold text-ink">Sex at birth (optional)</label>
                <select id="sexAtBirth" name="sexAtBirth" className={inputStyle}>
                  <option value="">Select if recorded</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="INTERSEX">Intersex</option>
                  <option value="UNSPECIFIED">Unspecified</option>
                </select>
              </div>
              <RegistrationInput name="phone" label="Phone with country code (optional)" type="tel" maxLength={16} error={errors.phone?.[0]} />
              <RegistrationInput name="email" label="Email (optional)" type="email" maxLength={254} error={errors.email?.[0]} />
            </div>
            <button type="submit" className={primaryButton}>{state.status === 'saving' ? 'Saving patient…' : 'Save patient'}</button>
          </fieldset>
        </form>
      )}
      {state.status === 'error' && <p role="alert" className="text-sm text-secondary">{state.message}</p>}
      {state.status === 'duplicate' && (
        <section className="space-y-3 rounded-xl border border-border bg-subtle p-4" aria-labelledby="possible-duplicates">
          <h3 id="possible-duplicates" className="font-semibold text-ink">Possible duplicate</h3>
          <p role="alert" className="text-sm text-secondary">Review the matching records before creating a patient. If one matches, continue from that record.</p>
          <ul className="space-y-2">
            {state.candidates.map((candidate) => (
              <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <div className="min-w-0 break-words">
                  <p className="font-semibold text-ink">{candidate.displayName}</p>
                  <p className="text-sm text-secondary">MRN {candidate.mrn}{candidate.dateOfBirth ? ` · Born ${candidate.dateOfBirth}` : ''}</p>
                </div>
                <Link
                  href={{ pathname: '/reception/patients/[patientId]', params: { patientId: candidate.id } }}
                  className={secondaryButton}
                  aria-label={`Review ${candidate.displayName}, MRN ${candidate.mrn}`}
                >Review patient</Link>
              </li>
            ))}
          </ul>
          {state.moreCandidates && <p className="text-sm text-secondary">More records may match. Use the confirmed patient ID or MRN to find the record.</p>}
        </section>
      )}
    </section>
  );
}

const inputStyle = 'min-h-12 w-full min-w-0 rounded-lg border border-control bg-surface px-3 text-ink';

function RegistrationInput({ name, label, type = 'text', maxLength, error }: {
  name: string;
  label: string;
  type?: 'text' | 'date' | 'tel' | 'email';
  maxLength?: number;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-semibold text-ink">{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        maxLength={maxLength}
        aria-required={name === 'givenName' || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={`${inputStyle} ${error ? 'border-red-500' : ''}`}
      />
      {error && <p id={`${name}-error`} role="alert" className="mt-1 text-sm text-secondary">{error}</p>}
    </div>
  );
}
