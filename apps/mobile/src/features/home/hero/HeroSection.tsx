import { PublicLink } from '@/components/layout/PublicLink';

import { container, primaryButton, secondaryButton } from '../styles';
import { HeroVisual } from './HeroVisual';

export function HeroSection() {
  return (
    <section id="home" className="border-b border-border bg-canvas bg-[radial-gradient(ellipse_at_top_left,var(--home-accent),transparent_66%)]" aria-labelledby="home-title">
      <div
        className={`${container} grid items-center gap-9 py-11 sm:py-16 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-12 xl:gap-16 xl:py-20`}>
        <div className="min-w-0">
          <h1
            id="home-title"
            className="max-w-[36rem] text-[clamp(2.65rem,6vw,4.4rem)] font-semibold leading-[1.02] tracking-[-.06em] text-ink lg:text-[clamp(3.15rem,4.8vw,4.65rem)]">
            Hospital care from <span className="text-primary">intake to discharge</span>
          </h1>
          <p className="mt-5 max-w-[30rem] text-[1.0625rem] leading-[1.65] text-secondary sm:text-lg">
            Manage admissions and beds, coordinate discharge, and link patients to their verified hospital records.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 sm:mt-8">
            <PublicLink href="/register-hospital" className={`${primaryButton} min-h-12 px-5`}>Register your hospital</PublicLink>
            <PublicLink href="/patient-access" className={`${secondaryButton} min-h-12 px-5`}>Open patient portal</PublicLink>
          </div>
          <a className="mt-3 inline-flex min-h-11 items-center rounded-md px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline" href="#features">Explore features</a>
        </div>
        <HeroVisual />
      </div>
    </section>
  );
}
