import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

export type StaffWorkspaceProps = {
  dashboard?: boolean;
  reception?: 'search' | 'details';
  patientId?: string;
};

export const StaffWorkspace: ComponentType<StaffWorkspaceProps> = () => <Redirect href="/login" />;
