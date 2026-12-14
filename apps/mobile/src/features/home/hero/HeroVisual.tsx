import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import { heroPhoto } from '../photos';
import { DashboardPreview } from './DashboardPreview';

export function HeroVisual() {
  return (
    <div className="relative min-w-0">
      <div className="relative aspect-[6/5] overflow-hidden rounded-[1.5rem] border border-border bg-subtle shadow-[0_28px_55px_-35px_var(--surface-shadow)]">
        <Image
          source={heroPhoto.source}
          accessibilityLabel={heroPhoto.alt}
          contentFit="cover"
          contentPosition={{ left: '54%', top: '48%' }}
          priority="high"
          style={StyleSheet.absoluteFill}
        />
      </div>
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-5 sm:left-5 sm:right-auto">
        <DashboardPreview />
      </div>
    </div>
  );
}
