import { Link } from 'expo-router';
import { useEffect, useState } from 'react';

import { primaryButton, secondaryButton } from '@/features/home/styles';

import { AdmissionForm } from './AdmissionForm.web';
import { PatientVisitHistory } from './LifecycleViews.web';
import { PatientWhatsApp } from './PatientWhatsApp.web';
import { PortalLinkReview } from './PortalLinkReview.web';
import { getPatient, hospitalPatientId, identityLabels, ReceptionApiError, receptionErrorMessage, sessionNeedsRestore, type PatientDetails } from './reception-api';

type DetailsState = { status: 'loading' | 'missing' } | { status: 'error'; message: string } | { status: 'ready'; patient: PatientDetails };

const birthDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const patientStatuses = { ACTIVE: 'Active', PROVISIONAL: 'Provisional', DECEASED: 'Deceased' };
const sexLabels = { FEMALE: 'Female', MALE: 'Male', INTERSEX: 'Intersex', UNSPECIFIED: 'Unspecified' };

function birthDate(patient: PatientDetails) {
  if (!patient.dateOfBirth) return null;
  const date = new Date(patient.dateOfBirth);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = birthDateFormat.format(date);
  return patient.birthDateEstimated ? `${formatted} (estimated)` : formatted;
}

export function ReceptionPatientDetails({ patientId, hospitalId, admission = false, onSessionChange, onAdmitted }: {
  patientId?: string;
  hospitalId: string;
  admission?: boolean;
  onSessionChange: () => void;
  onAdmitted?: () => void;
}) {
  const [view, setView] = useState<DetailsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const validId = patientId && hospitalPatientId.test(patientId) ? patientId : null;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    getPatient(hospitalId, validId, controller.signal).then((patient) => {
      if (!controller.signal.aborted) setView({ status: 'ready', patient });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (sessionNeedsRestore(error)) onSessionChange();
      else if (error instanceof ReceptionApiError && error.status === 404) setView({ status: 'missing' });
      else setView({ status: 'error', message: receptionErrorMessage(error, 'Could not load patient details.') });
    });
    return () => controller.abort();
  }, [validId, hospitalId, attempt, onSessionChange]);

  return (
    <section className="space-y-5 rounded-3xl border border-border bg-surface p-5 sm:p-8">
      <Link replace className={secondaryButton} href="/reception/register">Back to patient search</Link>
      <h2 className="text-2xl font-bold text-ink">{admission ? 'Admit patient' : 'Patient details'}</h2>
      {!validId || view.status === 'missing' ? (
        <p role="status" className="text-sm text-secondary">Patient record not found in the selected hospital.</p>
      ) : view.status === 'loading' ? (
        <p role="status" className="text-sm text-secondary">Loading patient details…</p>
      ) : view.status === 'error' ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-secondary">{view.message}</p>
          <button type="button" className={secondaryButton} onClick={() => {
            setView({ status: 'loading' });
            setAttempt((current) => current + 1);
          }}>Try again</button>
        </div>
      ) : view.status === 'ready' ? (
        <>
          <Demographics patient={view.patient} />
          {admission && view.patient.patientStatus === 'DECEASED' ? (
            <p role="status" className="text-sm text-secondary">This patient record is marked deceased. Select a record eligible for admission.</p>
          ) : admission ? (
            <AdmissionForm patientId={view.patient.id} hospitalId={hospitalId} onSessionChange={onSessionChange} onAdmitted={onAdmitted} />
          ) : view.patient.patientStatus !== 'DECEASED' && (
            <Link
              href={{ pathname: '/reception/admissions', params: { patientId: view.patient.id } }}
              className={primaryButton}
            >Continue to admission</Link>
          )}
          {!admission && view.patient.patientStatus !== 'DECEASED' && (
            <PatientWhatsApp hospitalId={hospitalId} patientId={view.patient.id} onSessionChange={onSessionChange} />
          )}
          {!admission && <PatientVisitHistory patientId={view.patient.id} hospitalId={hospitalId} onSessionChange={onSessionChange} />}
          {!admission && view.patient.patientStatus !== 'DECEASED' && <PortalLinkReview
            key={view.patient.id} patientId={view.patient.id} hospitalId={hospitalId} onSessionChange={onSessionChange}
          />}
        </>
      ) : null}
    </section>
  );
}

function Demographics({ patient }: { patient: PatientDetails }) {
  const fields = [
    ['Hospital patient ID', patient.id],
    ['Medical record number', patient.mrn],
    ['Date of birth', birthDate(patient)],
    ['Sex at birth', patient.sexAtBirth ? sexLabels[patient.sexAtBirth] : null],
    ['Identity status', identityLabels[patient.identityStatus]],
    ['Patient status', patientStatuses[patient.patientStatus]],
    ['Phone', patient.phone],
    ['Email', patient.email],
  ];

  return (
    <div className="space-y-4">
      <h3 className="break-words text-lg font-semibold text-ink">{patient.displayName}</h3>
      <dl className="grid gap-x-6 gap-y-4 border-t border-border pt-4 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm font-semibold text-ink">{label}</dt>
            <dd className="break-words text-sm text-secondary">{value || 'Not recorded'}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
