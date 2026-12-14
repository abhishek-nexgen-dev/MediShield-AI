import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Icon } from '@/features/home/Icon';
import { pageTitle, surfaceCard } from '@/features/home/styles';

type AccessFrameProps = {
  title: string;
  description: string;
  photo: { source: ComponentProps<typeof Image>['source']; title: string; description: string };
  icon: ComponentProps<typeof Icon>['name'];
  children: ReactNode;
};

export function AccessFrame({ title, description, photo, icon, children }: AccessFrameProps) {
  return (
    <section className={`${surfaceCard} mx-auto grid w-full max-w-[70rem] overflow-hidden md:grid-cols-[.92fr_1fr]`} aria-labelledby="access-title">
      <div className="flex min-w-0 flex-col justify-center px-5 py-7 sm:px-8 sm:py-10 lg:px-14 lg:py-12">
        <div className="mx-auto w-full max-w-[29rem]">
          <span className="mb-5 inline-grid size-11 place-items-center rounded-xl border border-border bg-accent text-on-accent">
            <Icon name={icon} size={22} />
          </span>
          <h1 id="access-title" className={pageTitle}>{title}</h1>
          <p className="mb-6 mt-3 max-w-sm text-[15px] leading-6 text-secondary">{description}</p>
          {children}
        </div>
      </div>
      <aside className="relative isolate hidden min-h-[36rem] flex-col justify-end overflow-hidden bg-[#102f28] p-8 text-white md:order-first md:flex lg:p-11">
        <Image source={photo.source} accessible={false} contentFit="cover" contentPosition="center" style={StyleSheet.absoluteFill} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_42%,rgba(7,31,25,.56)_74%,rgba(6,27,21,.96)_100%)]" />
        <div className="relative max-w-[22rem]">
          <div className="mb-4 h-px w-10 bg-emerald-200/80" aria-hidden="true" />
          <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.08] tracking-[-.04em]">{photo.title}</h2>
          <p className="mt-3 text-sm leading-6 text-emerald-50 lg:text-[15px]">{photo.description}</p>
        </div>
      </aside>
    </section>
  );
}
