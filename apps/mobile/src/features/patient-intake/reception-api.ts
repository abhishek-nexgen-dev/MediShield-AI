import { apiOrigin } from '@/constants/api';

export type IdentifierType = 'MRN' | 'PATIENT_ID';
export type PatientSummary = {
  id: string;
  displayName: string;
  mrn: string;
  identityStatus: 'PROVISIONAL' | 'PENDING_REVIEW' | 'VERIFIED';
};
export type PatientDetails = PatientSummary & {
  dateOfBirth: string | null;
  birthDateEstimated: boolean;
  patientStatus: 'PROVISIONAL' | 'ACTIVE' | 'DECEASED';
  phone: string | null;
  email: string | null;
};
type PatientLookup = {
  matchStatus: 'NO_MATCH' | 'AMBIGUOUS' | 'CANDIDATE';
  candidates: PatientSummary[];
};

export const hospitalPatientId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export const identityLabels = {
  PROVISIONAL: 'Provisional',
  PENDING_REVIEW: 'Pending review',
  VERIFIED: 'Verified',
};

export class ReceptionApiError extends Error {
  constructor(readonly status: number) {
    super('Patient request failed.');
  }
}

async function request<T>(path: string, hospitalId: string, signal: AbortSignal, body?: object) {
  const response = await fetch(`${apiOrigin}/api/v1/patients/${path}`, {
    cache: 'no-store',
    credentials: 'include',
    signal,
    headers: {
      'X-Hospital-Context': hospitalId,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new ReceptionApiError(response.status);
  const { data } = await response.json() as { data: T & { hospitalId: string } };
  if (data.hospitalId !== hospitalId) throw new ReceptionApiError(409);
  return data;
}

export function lookupPatient(hospitalId: string, identifierType: IdentifierType, identifier: string, signal: AbortSignal) {
  return request<PatientLookup>('lookup', hospitalId, signal, { identifierType, identifier });
}

export function getPatient(hospitalId: string, patientId: string, signal: AbortSignal) {
  return request<PatientDetails>(encodeURIComponent(patientId), hospitalId, signal);
}

export function receptionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ReceptionApiError) {
    if (error.status === 403) return 'Your current role cannot access reception patient records.';
    if (error.status === 429) return 'Too many patient requests. Try again in a minute.';
  }
  return fallback;
}

export function sessionNeedsRestore(error: unknown) {
  return error instanceof ReceptionApiError && (error.status === 401 || error.status === 409);
}
