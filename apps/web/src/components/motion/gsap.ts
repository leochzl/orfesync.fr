'use client';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

if (typeof window !== 'undefined') gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/** Animations « douces » : tout le monde sauf prefers-reduced-motion. */
export const MOTION = '(prefers-reduced-motion: no-preference)';
/** Scènes épinglées (pin / scrub) : desktop uniquement, comme roveia (≥ 992 px). */
export const DESKTOP = '(min-width: 992px) and (prefers-reduced-motion: no-preference)';

export { gsap, ScrollTrigger, SplitText, useGSAP };
