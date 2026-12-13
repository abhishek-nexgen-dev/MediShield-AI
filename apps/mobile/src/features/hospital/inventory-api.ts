import { apiOrigin } from '@/constants/api';

export type BedStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE' | 'OUT_OF_SERVICE';
export type BedReadiness = Exclude<BedStatus, 'AVAILABLE' | 'OCCUPIED'> | 'READY';
export type Ward = {
  id: string;
  code: string;
  name: string;
  floor: string | null;
  wardType: string | null;
  department: string;
  beds: { total: number; occupied: number; available: number; cleaning: number; maintenance: number; outOfService: number };
};
export type Bed = {
  id: string;
  wardId: string;
  wardName: string;
  wardCode: string;
  label: string;
  bedType: string | null;
  readiness: BedReadiness;
  status: BedStatus;
};
export type InventoryPage<T> = {
  hospitalId: string;
  items: T[];
  nextCursor: string | null;
  ward?: Pick<Ward, 'id' | 'code' | 'name'> | null;
};

export class InventoryError extends Error {
  constructor(readonly status: number) {
    super('Could not load hospital inventory.');
  }
}

export async function fetchInventory<T>(hospitalId: string, path: string, cursor: string | null, signal: AbortSignal) {
  const [route, query] = path.split('?');
  const params = new URLSearchParams(query);
  if (cursor) params.set('cursor', cursor);
  const response = await fetch(`${apiOrigin}/api/v1/${route}?${params}`, {
    headers: { 'X-Hospital-Context': hospitalId },
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new InventoryError(response.status);
  const { data } = await response.json() as { data: InventoryPage<T> };
  if (data.hospitalId !== hospitalId) throw new InventoryError(409);
  return data;
}
