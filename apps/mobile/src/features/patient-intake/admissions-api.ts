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
  status: 'PLANNED' | 'ACTIVE' | 'DISCHARGE_PENDING' | 'DISCHARGED' | 'CANCELLED';
  version: number;
  admittedAt: string | null;
  dischargedAt: string | null;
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
export type DoctorAdmission = AdmissionRow & { summary: DischargeSummary | null };
export type SummaryFields = {
  summaryText: string | null;
  diagnosisSummary: string | null;
  dischargeInstructions: string | null;
  followUpInstructions: string | null;
};
export type DischargeSummary = SummaryFields & {
  id: string;
  version: number;
  status: 'DRAFT' | 'SIGNED' | 'REJECTED';
  reason: string;
  signedAt: string | null;
  releasedAt: string | null;
};
export type PatientVisit = Pick<Admission, 'id' | 'encounterNumber' | 'status' | 'admittedAt' | 'dischargedAt'> & { encounterType: string };
export type BedMovement = { id: string; bedLabel: string; wardName: string; startedAt: string; endedAt: string | null };
export type CleaningBed = { id: string; label: string; wardName: string; version: number };

export type Page<T> = { items: T[]; nextCursor: string | null };

async function request<T>(hospitalId: string, path: string, signal: AbortSignal, body?: object, key?: string, method = 'POST') {
  const response = await fetch(`${apiOrigin}/api/v1/${path}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
    headers: {
      'X-Hospital-Context': hospitalId,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(key && { 'Idempotency-Key': key }),
    },
    ...(body && { method, body: JSON.stringify(body) }),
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

function getPage<T>(hospitalId: string, path: string, cursor: string | null, signal: AbortSignal) {
  return request<Page<T>>(hospitalId, cursor ? `${path}?cursor=${encodeURIComponent(cursor)}` : path, signal);
}

export function doctorAdmissions(hospitalId: string, cursor: string | null, signal: AbortSignal) {
  return getPage<AdmissionRow>(hospitalId, 'doctor/admissions', cursor, signal);
}

export function getDoctorAdmission(hospitalId: string, admissionId: string, signal: AbortSignal) {
  return request<DoctorAdmission>(hospitalId, `admissions/${encodeURIComponent(admissionId)}`, signal);
}

export function patientVisits(hospitalId: string, patientId: string, cursor: string | null, signal: AbortSignal) {
  return getPage<PatientVisit>(hospitalId, `patients/${encodeURIComponent(patientId)}/visits`, cursor, signal);
}

export function bedHistory(hospitalId: string, admissionId: string, cursor: string | null, signal: AbortSignal) {
  return getPage<BedMovement>(hospitalId, `admissions/${encodeURIComponent(admissionId)}/bed-history`, cursor, signal);
}

export function transferBed(hospitalId: string, admission: Admission, bed: { id: string; wardId: string }, reason: string, signal: AbortSignal) {
  return request(hospitalId, `admissions/${encodeURIComponent(admission.id)}/transfer`, signal, {
    targetWardId: bed.wardId, targetBedId: bed.id, reason, expectedVersion: admission.version,
  });
}

export function createSummary(hospitalId: string, admissionId: string, reason: string, signal: AbortSignal) {
  return request<DischargeSummary>(hospitalId, `admissions/${encodeURIComponent(admissionId)}/discharge-summaries`, signal, { reason });
}

export function saveSummary(hospitalId: string, summary: DischargeSummary, fields: SummaryFields, signal: AbortSignal) {
  return request<DischargeSummary>(hospitalId, `discharge-summaries/${encodeURIComponent(summary.id)}`, signal,
    { ...fields, expectedVersion: summary.version }, undefined, 'PATCH');
}

export function signSummary(hospitalId: string, summary: DischargeSummary, key: string, signal: AbortSignal) {
  return request<DischargeSummary>(hospitalId, `discharge-summaries/${encodeURIComponent(summary.id)}/sign`, signal,
    { reviewed: true, expectedVersion: summary.version }, key);
}

export function dischargeAdmission(hospitalId: string, admission: DoctorAdmission, summaryId: string, key: string, signal: AbortSignal) {
  return request(hospitalId, `admissions/${encodeURIComponent(admission.id)}/discharge`, signal,
    { summaryId, expectedVersion: admission.version }, key);
}

export function releaseSummary(hospitalId: string, patientId: string, summary: DischargeSummary, signal: AbortSignal) {
  return request(hospitalId, `patients/${encodeURIComponent(patientId)}/record-releases`, signal, {
    sourceId: summary.id, sourceVersion: summary.version, sourceType: 'DISCHARGE_SUMMARY',
    audience: 'PATIENT', reason: 'Reviewed patient copy',
  });
}

export function cleaningBeds(hospitalId: string, cursor: string | null, signal: AbortSignal) {
  return getPage<CleaningBed>(hospitalId, 'ward/beds/cleaning', cursor, signal);
}

export function markBedReady(hospitalId: string, bed: CleaningBed, signal: AbortSignal) {
  return request(hospitalId, `beds/${encodeURIComponent(bed.id)}/readiness`, signal,
    { status: 'READY', expectedVersion: bed.version, reason: 'Cleaning completed' });
}
