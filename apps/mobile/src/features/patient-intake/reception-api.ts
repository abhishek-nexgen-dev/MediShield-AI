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
  sexAtBirth: 'FEMALE' | 'MALE' | 'INTERSEX' | 'UNSPECIFIED' | null;
  patientStatus: 'PROVISIONAL' | 'ACTIVE' | 'DECEASED';
  phone: string | null;
  email: string | null;
};
export type PatientRegistration = {
  givenName: string;
  familyName?: string;
  dateOfBirth?: string;
  birthDateEstimated: boolean;
  sexAtBirth?: NonNullable<PatientDetails['sexAtBirth']>;
  phone?: string;
  email?: string;
};
export type RegisteredPatient = Pick<PatientSummary, 'id' | 'mrn' | 'identityStatus'> & { version: number };
export type DuplicateCandidate = PatientSummary & Pick<PatientDetails, 'dateOfBirth'>;
type DuplicateResult = { hospitalId: string; candidates: DuplicateCandidate[]; moreCandidates: boolean };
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
  constructor(readonly status: number, readonly code?: string, readonly details?: DuplicateResult) {
    super('Patient request failed.');
  }
}

async function request<T>(path: string, hospitalId: string, signal: AbortSignal, body?: object, registrationKey?: string) {
  const response = await fetch(`${apiOrigin}/api/v1/patients${path}`, {
    cache: 'no-store',
    credentials: 'include',
    signal,
    headers: {
      'X-Hospital-Context': hospitalId,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(registrationKey && { 'Idempotency-Key': registrationKey }),
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (payload?.error?.code === 'POSSIBLE_DUPLICATE' && payload.error.details?.hospitalId !== hospitalId) {
      throw new ReceptionApiError(409, 'HOSPITAL_CONTEXT_CHANGED');
    }
    throw new ReceptionApiError(response.status, payload?.error?.code, payload?.error?.details);
  }
  const { data } = await response.json() as { data: T & { hospitalId: string } };
  if (data.hospitalId !== hospitalId) throw new ReceptionApiError(409, 'HOSPITAL_CONTEXT_CHANGED');
  return data;
}

export function lookupPatient(hospitalId: string, identifierType: IdentifierType, identifier: string, signal: AbortSignal) {
  return request<PatientLookup>('/lookup', hospitalId, signal, { identifierType, identifier });
}

export function getPatient(hospitalId: string, patientId: string, signal: AbortSignal) {
  return request<PatientDetails>(`/${encodeURIComponent(patientId)}`, hospitalId, signal);
}

export function registerPatient(hospitalId: string, profile: PatientRegistration, idempotencyKey: string, signal: AbortSignal) {
  return request<RegisteredPatient>('', hospitalId, signal, profile, idempotencyKey);
}

export function receptionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ReceptionApiError) {
    if (error.status === 403) return 'Your current role cannot access reception patient records.';
    if (error.status === 429) return 'Too many patient requests. Try again in a minute.';
  }
  return fallback;
}

export function sessionNeedsRestore(error: unknown) {
  return error instanceof ReceptionApiError && (error.status === 401 || error.code === 'HOSPITAL_CONTEXT_CHANGED');
}
