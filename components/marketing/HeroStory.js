import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HERO_COPY } from "@/lib/content";

/**
 * Hero: one full-bleed classroom photo, bottom gradient, huge plain headline
 * bottom left, one price button, one text link, four real-number specs.
 * Palette sampled from this photo: deep #010303, light #F9F9EF, accent #21CF44.
 */
export default function HeroStory() {
  return (
    <section
      id="hero-section"
      className="hero-canvas relative isolate min-h-[calc(100svh-4rem)] overflow-hidden bg-deep text-light"
    >
      <Image
        src="/hero/classroom-hero.jpg"
        alt="An Indian coaching classroom with a teacher beside a whiteboard and a phone on the desk showing a new message."
        fill
        priority
        sizes="100vw"
        className="object-cover object-[70%_50%] sm:object-[68%_50%]"
        style={{ zIndex: 0 }}
      />
      <div
        aria-hidden="true"
        className="hero-scrim pointer-events-none absolute inset-0"
        style={{ zIndex: 1 }}
      />

      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[1280px] flex-col justify-end px-5 pb-10 pt-24 sm:px-8 sm:pb-14 lg:px-12">
        <p className="hero-rise inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-light">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
          {HERO_COPY.eyebrow}
        </p>

        <h1
          className="hero-rise mt-5 text-[clamp(40px,6.6vw,96px)] font-extrabold leading-[0.98] tracking-[-0.03em] text-light"
          style={{ animationDelay: "70ms" }}
        >
          <span className="block">{HERO_COPY.headlineTop}</span>
          <span className="block">{HERO_COPY.headlineBottom}</span>
        </h1>

        <p
          className="hero-rise mt-5 max-w-[48ch] text-base leading-relaxed text-light/85 sm:text-lg"
          style={{ animationDelay: "140ms" }}
        >
          {HERO_COPY.subheadline}
        </p>

        <div
          id="hero-primary-ctas"
          className="hero-rise mt-8 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-6"
          style={{ animationDelay: "210ms" }}
        >
          <Link
            href={HERO_COPY.primaryCta.href}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-light px-7 text-sm font-bold text-deep hover:bg-light/90"
          >
            <span>{HERO_COPY.primaryCta.label}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href={HERO_COPY.secondaryCta.href}
            className="inline-flex min-h-[52px] items-center justify-center px-2 text-sm font-semibold text-light underline decoration-light/40 underline-offset-8 hover:decoration-light"
          >
            {HERO_COPY.secondaryCta.label}
          </a>
        </div>

        <ul
          className="hero-rise mt-8 grid grid-cols-2 gap-x-6 gap-y-2.5 border-t border-light/15 pt-5 text-xs text-light/80 sm:flex sm:flex-wrap sm:gap-x-0 sm:text-[13px]"
          style={{ animationDelay: "280ms" }}
        >
          {HERO_COPY.specs.map((spec, index) => (
            <li
              key={spec}
              className={`tnum ${
                index > 0 ? "sm:border-l sm:border-light/20 sm:pl-6" : ""
              } ${index > 0 ? "sm:ml-6" : ""}`}
            >
              {spec}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
