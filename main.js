/* ==========================================================================
   main.js — entry point: inisialisasi scene, smooth scroll, dan animasi
   ========================================================================== */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initAnimations } from './animations.js';

gsap.registerPlugin(ScrollTrigger);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Scene 3D: di-load lazy (three.js besar) agar konten tampil lebih dulu ---------- */
// Proxy menyimpan state terakhir sehingga scroll sebelum scene siap tidak hilang
const state = { progress: 0, step: -1, pulse: 0.4 };
let live = null;
const scene = {
  setProgress: (v) => ((state.progress = v), live?.setProgress(v)),
  setStep: (v) => ((state.step = v), live?.setStep(v)),
  setPulse: (v) => ((state.pulse = v), live?.setPulse(v)),
};
import('./scene.js')
  .then(({ createScene }) => {
    live = createScene(document.getElementById('bg'), { reduced });
    if (!live) return document.documentElement.classList.add('no-webgl'); // fallback gradient
    live.setProgress(state.progress);
    live.setStep(state.step);
    live.setPulse(state.pulse);
  })
  .catch(() => document.documentElement.classList.add('no-webgl'));

/* ---------- Smooth scroll (Lenis) disinkronkan dengan ScrollTrigger ---------- */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ---------- Anchor link ---------- */
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    const target = id.length > 1 ? document.querySelector(id) : null;
    if (!target || !lenis) return; // tanpa Lenis: biarkan perilaku native
    e.preventDefault();
    lenis.scrollTo(target, { offset: -parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || -72 });
  });
});

document.getElementById('year').textContent = new Date().getFullYear();

/* ---------- Animasi UI ---------- */
initAnimations({ scene, reduced });
