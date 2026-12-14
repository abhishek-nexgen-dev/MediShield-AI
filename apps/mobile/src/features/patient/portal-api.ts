import { apiOrigin } from '@/constants/api';

export type PortalLink = { id: string; hospitalId: string; hospitalName: string; status: 'ACTIVE' };
export type VerifiedRecord = PortalLink & { displayName: string; verifiedAt: string };
export type PortalAccount = { userId: string; email: string; links: PortalLink[] };
export type LinkRequest = { id: string; hospitalName: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED'; createdAt: string };
export type ReviewState = {
  hospitalId: string;
  patient: { id: string; email: string | null; version: number };
  invitationPending: boolean;
  request: { id: string; version: number; email: string } | null;
  link: { id: string; version: number } | null;
};

export class PortalError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('The patient portal request failed.');
  }
}

async function api<T>(path: string, signal: AbortSignal, body?: object, hospitalId?: string) {
  const response = await fetch(`${apiOrigin}/api/v1/${path}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(hospitalId && { 'X-Hospital-Context': hospitalId }),
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  const envelope = await response.json().catch(() => null);
  if (!response.ok) throw new PortalError(response.status, envelope?.error?.code);
  if (hospitalId && envelope.data.hospitalId !== hospitalId) throw new PortalError(409, 'HOSPITAL_CONTEXT_CHANGED');
  return envelope.data as T;
}

const portal = 'patient-portal';
const patientPath = (patientId: string) => `patients/${encodeURIComponent(patientId)}`;

export const startSignup = (email: string, signal: AbortSignal) => api(portal + '/accounts', signal, { email });
export const verifySignup = (input: { token: string; password: string; confirmPassword: string }, signal: AbortSignal) =>
  api(portal + '/accounts/verify', signal, input);
export const loginPatient = (credentials: { email: string; password: string }, signal: AbortSignal) =>
  api('auth/login', signal, { ...credentials, contextType: 'PATIENT' });

async function authenticated<T>(path: string, signal: AbortSignal, body?: object) {
  try {
    return await api<T>(path, signal, body);
  } catch (error) {
    if (!(error instanceof PortalError) || error.status !== 401) throw error;
    await api('auth/refresh', signal, { contextType: 'PATIENT' });
    return api<T>(path, signal, body);
  }
}

export const restorePortal = (signal: AbortSignal) => authenticated<PortalAccount>(portal + '/me', signal);
export const readLink = (id: string, signal: AbortSignal) => authenticated<VerifiedRecord>(portal + '/links/' + encodeURIComponent(id), signal);
export const linkRequests = (cursor: string | null, signal: AbortSignal) => authenticated<{ items: LinkRequest[]; nextCursor: string | null }>(
  portal + '/link-requests' + (cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''), signal,
);
export const acceptInvitation = (invitationToken: string, signal: AbortSignal) => authenticated(portal + '/link-requests', signal, { invitationToken });
export const signOutPortal = (signal: AbortSignal) => authenticated(portal + '/logout', signal, {});

export const reviewState = (hospitalId: string, patientId: string, signal: AbortSignal) =>
  api<ReviewState>(patientPath(patientId) + '/portal-linking', signal, undefined, hospitalId);
export const issueInvitation = (hospitalId: string, patientId: string, input: {
  expectedVersion: number; evidenceRef: string; verifiedEmail?: string; identityConfirmed: boolean; contactConfirmed: boolean;
}, signal: AbortSignal) => api(patientPath(patientId) + '/portal-invitations', signal, input, hospitalId);
export const reviewRequest = (hospitalId: string, patientId: string, requestId: string, input: {
  expectedVersion: number; decision: 'APPROVE' | 'REJECT'; evidenceRef: string; reason: string; identityConfirmed: boolean;
}, signal: AbortSignal) => api(patientPath(patientId) + `/portal-link-requests/${encodeURIComponent(requestId)}/review`, signal, input, hospitalId);
export const revokeLink = (hospitalId: string, patientId: string, linkId: string, input: {
  expectedVersion: number; reason: string;
}, signal: AbortSignal) => api(patientPath(patientId) + `/portal-links/${encodeURIComponent(linkId)}/revoke`, signal, input, hospitalId);
