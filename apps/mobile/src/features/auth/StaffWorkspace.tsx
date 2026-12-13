import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

export const StaffWorkspace: ComponentType<{ dashboard?: boolean }> = () => <Redirect href="/login" />;
