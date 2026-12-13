import { apiOrigin } from '@/constants/api';

export const staffWorkspaces = {
  HOSPITAL_ADMIN: { slug: 'hospital-admin', title: 'Hospital administration' },
  RECEPTIONIST: { slug: 'reception', title: 'Reception' },
  DOCTOR: { slug: 'doctor', title: 'Doctor workspace' },
  NURSE: { slug: 'nursing', title: 'Nursing workspace' },
  WARD_STAFF: { slug: 'ward', title: 'Ward operations' },
  LAB_TECH: { slug: 'lab', title: 'Laboratory workspace' },
} as const;

export type StaffRole = keyof typeof staffWorkspaces;
export type StaffMembership = {
  membership_id: string;
  hospital_id: string;
  hospital_name: string;
  hospital_code: string;
  role: StaffRole;
};
export type StaffSession = {
  user: { id: string; displayName: string };
  hospitalMemberships: StaffMembership[];
  context: {
    contextType: 'STAFF';
    hospitalId: string;
    hospitalCode: string;
    hospitalName: string;
    membershipId: string;
    role: StaffRole;
  };
};

export function staffDestination(session: StaffSession) {
  if (session.context.role === 'HOSPITAL_ADMIN') return '/dashboard' as const;

  return {
    pathname: '/staff/[workspace]' as const,
    params: { workspace: staffWorkspaces[session.context.role].slug },
  };
}

class AuthRequestError extends Error {
  constructor(readonly status: number) {
    super('Staff authentication request failed.');
  }
}

async function authRequest<T>(path: string, body?: Record<string, string>): Promise<T> {
  const response = await fetch(`${apiOrigin}/api/v1/auth/${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new AuthRequestError(response.status);
  if (!payload?.data) throw new Error('Invalid authentication response.');
  return payload.data as T;
}

async function readSession(): Promise<StaffSession | null> {
  const session = await authRequest<StaffSession | { context: null }>('me');
  if (!session.context || session.context.contextType !== 'STAFF') return null;
  if (!Object.hasOwn(staffWorkspaces, session.context.role)) {
    throw new AuthRequestError(403);
  }
  const authorized = session.hospitalMemberships.filter(
    ({ role }) => Object.hasOwn(staffWorkspaces, role),
  );
  return { ...session, hospitalMemberships: authorized };
}

function expired(error: unknown) {
  return error instanceof AuthRequestError && error.status === 401;
}

function denied(error: unknown) {
  return error instanceof AuthRequestError && error.status === 403;
}

function refresh(hospitalId?: string) {
  return authRequest('refresh', { contextType: 'STAFF', ...(hospitalId && { hospitalId }) });
}

// Cookie mutations are serialized across tabs where Web Locks are available.
let pendingAuth: Promise<unknown> = Promise.resolve();
function exclusively<T>(operation: () => Promise<T>): Promise<T> {
  const next = pendingAuth.then(() => {
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request('medishield-staff-auth', operation) : operation();
  });
  pendingAuth = next.catch(() => {});
  return next;
}

export function restoreStaffSession() {
  return exclusively(async () => {
    try {
      return await readSession();
    } catch (error) {
      if (denied(error)) return null;
      if (!expired(error)) throw error;
    }

    try {
      await refresh();
      return await readSession();
    } catch (error) {
      if (expired(error) || denied(error)) return null;
      throw error;
    }
  });
}

export function signInStaff(email: string, password: string) {
  return exclusively(async () => {
    try {
      await authRequest('login', { email, password, contextType: 'STAFF' });
    } catch (error) {
      if (expired(error)) return { error: 'Invalid email or password.' } as const;
      if (denied(error)) return { error: 'This account does not have an active hospital staff assignment.' } as const;
      throw error;
    }

    const session = await readSession();
    return session
      ? { session } as const
      : { error: 'This account does not have an active hospital staff assignment.' } as const;
  });
}

export function switchStaffHospital(hospitalId: string) {
  return exclusively(async () => {
    try {
      await refresh(hospitalId);
      return { session: await readSession() } as const;
    } catch (error) {
      if (expired(error)) return { session: null } as const;
      if (denied(error)) return { error: 'This hospital is unavailable for your account.' } as const;
      throw error;
    }
  });
}

export function signOutStaff() {
  return exclusively(async () => {
    try {
      await authRequest('logout', {});
    } catch (error) {
      if (!expired(error) && !denied(error)) throw error;
      try {
        await refresh();
        await authRequest('logout', {});
      } catch (retryError) {
        if (!expired(retryError) && !denied(retryError)) throw retryError;
      }
    }
  });
}
