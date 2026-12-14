import { apiOrigin } from '@/constants/api';

import { ReceptionApiError } from './reception-api';

export type ReviewRequest = {
  id: string;
  version: number;
  status: 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  patientId: string;
  patientName: string;
  mrn: string;
  wardId: string;
  wardName: string;
  admissionDecisionId: string | null;
};

export type Admission = {
  id: string;
  patientId: string;
  encounterNumber: string;
  status: 'ACTIVE' | 'DISCHARGE_PENDING';
  admittedAt: string | null;
  bedId: string | null;
};

export type AdmissionRow = Admission & {
  patientName: string;
  mrn: string;
  bedLabel: string | null;
  wardName: string | null;
};

type WristbandSummary = { id: string; expiresAt: string; expired: boolean };
export type AdmissionDetail = AdmissionRow & { wristband: WristbandSummary | null };
export type PrintableWristband = Omit<WristbandSummary, 'expired'> & { admissionId: string; qrPayload: string };

type Page<T> = { items: T[]; nextCursor: string | null };

async function request<T>(hospitalId: string, path: string, signal: AbortSignal, body?: object, key?: string) {
  const response = await fetch(`${apiOrigin}/api/v1/${path}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
    headers: {
      'X-Hospital-Context': hospitalId,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(key && { 'Idempotency-Key': key }),
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  const envelope = await response.json().catch(() => null);
  if (!response.ok) throw new ReceptionApiError(response.status, envelope?.error?.code);
  if (envelope?.data?.hospitalId !== hospitalId) throw new ReceptionApiError(409, 'HOSPITAL_CONTEXT_CHANGED');
  return envelope.data as T;
}

export function admissionRequests(hospitalId: string, signal: AbortSignal, patientId?: string) {
  return request<{ items: ReviewRequest[] }>(
    hospitalId, patientId ? `reception/queue?patientId=${encodeURIComponent(patientId)}` : 'reception/queue', signal,
  );
}

export function requestAdmissionReview(hospitalId: string, patientId: string, wardId: string, signal: AbortSignal) {
  return request(hospitalId, 'reception/queue', signal, { patientId, wardId, identityConfirmed: true });
}

export function reviewAdmission(hospitalId: string, review: ReviewRequest, decision: 'APPROVE_ADMISSION' | 'REJECT_ADMISSION', signal: AbortSignal) {
  return request(hospitalId, `reception/queue/${encodeURIComponent(review.id)}/admission-decisions`, signal, {
    wardId: review.wardId, expectedVersion: review.version, decision,
  });
}

export function createAdmission(hospitalId: string, patientId: string, admissionDecisionId: string, bedId: string, key: string, signal: AbortSignal) {
  return request<Admission>(hospitalId, 'admissions', signal, { patientId, admissionDecisionId, bedId }, key);
}

export function listAdmissions(hospitalId: string, signal: AbortSignal, cursor?: string | null, patientId?: string) {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  if (patientId) params.set('patientId', patientId);
  return request<Page<AdmissionRow>>(hospitalId, `admissions?${params}`, signal);
}

export function getAdmission(hospitalId: string, admissionId: string, signal: AbortSignal) {
  return request<AdmissionDetail>(hospitalId, `admissions/${encodeURIComponent(admissionId)}`, signal);
}

export function issueWristband(hospitalId: string, admissionId: string, signal: AbortSignal, expectedWristbandId?: string) {
  return request<PrintableWristband>(hospitalId, `admissions/${encodeURIComponent(admissionId)}/wristbands`, signal,
    expectedWristbandId ? { replaceExisting: true, expectedWristbandId } : { replaceExisting: false });
}

export function reprintWristband(hospitalId: string, admissionId: string, wristbandId: string, signal: AbortSignal) {
  return request<PrintableWristband>(hospitalId, `admissions/${encodeURIComponent(admissionId)}/wristbands/reprint`, signal, { wristbandId });
}
