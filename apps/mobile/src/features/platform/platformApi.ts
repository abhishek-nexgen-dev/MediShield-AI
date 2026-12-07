export const platformPageSize = 10;

export const applicationStatuses = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  NEEDS_CHANGES: 'Needs changes',
  APPROVED: 'Approved',
  PROVISIONED: 'Provisioned',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

export type ApplicationStatus = keyof typeof applicationStatuses;

export const hospitalStatuses = {
  SETUP_PENDING: 'Setup pending',
  ACTIVE: 'Active',
  RESTRICTED: 'Restricted',
  SUSPENDED: 'Suspended',
  ARCHIVED: 'Archived',
};

export type HospitalStatus = keyof typeof hospitalStatuses;

export type PlatformDashboardData = {
  hospitalsByStatus: Partial<Record<HospitalStatus, number>>;
  applicationsByStatus: Partial<Record<ApplicationStatus, number>>;
  usersByStatus: Record<string, number>;
};

export const reviewDecisions = {
  UNDER_REVIEW: 'Mark under review',
  NEEDS_CHANGES: 'Request changes',
  APPROVED: 'Approve application',
  REJECTED: 'Reject application',
};

export type ReviewDecision = keyof typeof reviewDecisions;

export type PlatformSession = {
  accessToken: string;
  user: { email: string; displayName: string | null; role: 'PLATFORM_ADMIN' };
};

export type ApplicationSummary = {
  id: string;
  legal_name: string;
  display_name: string | null;
  city: string;
  state: string | null;
  country_code: string;
  status: ApplicationStatus;
  version: number;
  submitted_at: string | null;
  created_at: string;
};

export type ApplicationDetails = ApplicationSummary & {
  business_reference: string | null;
  registration_authority: string | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string | null;
  requested_role: string;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  timezone: string;
  decided_at: string | null;
};

export type HospitalSummary = {
  id: string;
  code: string;
  legal_name: string;
  display_name: string | null;
  city: string | null;
  state: string | null;
  status: HospitalStatus;
  version: number;
  activated_at: string | null;
  created_at: string;
};

export type HospitalDetails = HospitalSummary & {
  application_id: string | null;
  business_reference: string | null;
  registration_authority: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website_url: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  country_code: string | null;
  timezone: string | null;
  archived_at: string | null;
  updated_at: string;
};

export type PlatformPage<T> = { items: T[]; limit: number; offset: number; total?: number };

export type ReviewInput = { decision: ReviewDecision; reason: string; expectedVersion: number };
export type ReviewResult = {
  application: Pick<ApplicationDetails, 'id' | 'status' | 'version' | 'decided_at'>;
  hospital?: { id: string; code: string };
  emailNotification?: { sent: boolean; reason?: string };
};

export class PlatformApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function accessTokenExpiry(token: string) {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(encoded)) as { exp?: unknown };
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export function isReviewable(status: ApplicationStatus) {
  return status !== 'PROVISIONED' && status !== 'REJECTED' && status !== 'WITHDRAWN';
}

function pageQuery(offset: number, status?: ApplicationStatus | HospitalStatus) {
  const params = new URLSearchParams({ limit: String(platformPageSize), offset: String(offset) });
  if (status) params.set('status', status);
  return params;
}

export function createPlatformApi(apiOrigin: string) {
  const base = `${apiOrigin.replace(/\/+$/, '')}/api/v1/platform`;

  async function request<T>(path: string, { token, body, signal }: { token?: string; body?: object; signal?: AbortSignal } = {}) {
    if (!apiOrigin) throw new PlatformApiError(0, 'NOT_CONFIGURED');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';

    const timeout = AbortSignal.timeout(15_000);
    let response: Response;
    try {
      response = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        credentials: 'omit',
        cache: 'no-store',
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch {
      throw new PlatformApiError(0, 'CONNECTION_ERROR');
    }
    const payload: { data?: T; error?: { code?: string } } | null = await response.json().catch(() => null);
    if (!response.ok || !payload?.data) {
      throw new PlatformApiError(response.status, payload?.error?.code ?? 'UNEXPECTED_RESPONSE');
    }
    return payload.data;
  }

  return {
    async login(email: string, password: string) {
      const { accessToken, user } = await request<PlatformSession>('/auth/login', { body: { email: email.trim(), password } });
      if (typeof accessToken !== 'string' || !accessToken || user?.role !== 'PLATFORM_ADMIN') {
        throw new PlatformApiError(403, 'FORBIDDEN');
      }
      return { accessToken, user };
    },
    dashboard(token: string, signal?: AbortSignal) {
      return request<PlatformDashboardData>('/dashboard', { token, signal });
    },
    list(token: string, offset: number, status?: ApplicationStatus, signal?: AbortSignal) {
      return request<PlatformPage<ApplicationSummary>>(`/hospital-applications?${pageQuery(offset, status)}`, { token, signal });
    },
    detail(token: string, id: string, signal?: AbortSignal) {
      return request<ApplicationDetails>(`/hospital-applications/${encodeURIComponent(id)}`, { token, signal });
    },
    review(token: string, id: string, input: ReviewInput, signal?: AbortSignal) {
      return request<ReviewResult>(`/hospital-applications/${encodeURIComponent(id)}/review`, {
        token,
        body: { ...input, reason: input.reason.trim() },
        signal,
      });
    },
    hospitals(token: string, offset: number, status?: HospitalStatus, signal?: AbortSignal) {
      return request<PlatformPage<HospitalSummary>>(`/hospitals?${pageQuery(offset, status)}`, { token, signal });
    },
    hospital(token: string, id: string, signal?: AbortSignal) {
      return request<HospitalDetails>(`/hospitals/${encodeURIComponent(id)}`, { token, signal });
    },
  };
}
