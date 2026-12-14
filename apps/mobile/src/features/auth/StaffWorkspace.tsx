import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

export type StaffWorkspaceProps = {
  dashboard?: boolean;
  inventory?: 'wards' | 'beds';
  wardId?: string;
  bedFilter?: string;
  reviewAdmissions?: boolean;
  doctorAdmissions?: 'list' | 'details';
  cleaningBeds?: boolean;
  reception?: 'search' | 'details' | 'create' | 'admission' | 'admission-detail';
  patientId?: string;
  admissionId?: string;
};

export const StaffWorkspace: ComponentType<StaffWorkspaceProps> = () => <Redirect href="/login" />;
