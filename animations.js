/* ==========================================================================
   animations.js — semua animasi GSAP / ScrollTrigger + interaksi UI
   ========================================================================== */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

export function initAnimations({ scene, reduced }) {
  initCompareSliders(); // fungsional juga saat reduced-motion

  if (reduced) {
    // Versi statis: semua langkah aktif, garis penuh, metrik langsung tampil
    $$('.step, .stage').forEach((el) => el.classList.add('is-active'));
    gsap.set(['.steps-fill', '.timeline-fill'], { scale: 1 });
    return;
  }

  heroIntro();
  sceneMorph(scene);
  sectionReveals();
  problemCards();
  approachSteps(scene);
  serviceCards();
  metricCounters();
  engagementTimeline();
  finalCta(scene);
  magneticButtons();
  customCursor();
  navState();
}

/* ---------- HERO: headline per kata, staggered ---------- */
function heroIntro() {
  const lines = $$('.hero-title .hl');
  const words = [];
  lines.forEach((line) => {
    const parts = line.textContent.trim().split(/\s+/);
    line.textContent = '';
    parts.forEach((w, i) => {
      const span = document.createElement('span');
      span.className = 'word';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = w + (i < parts.length - 1 ? ' ' : '');
      line.appendChild(span);
      words.push(span);
    });
  });

  gsap
    .timeline({ defaults: { ease: 'power3.out' }, delay: 0.15 })
    .from('.hero .eyebrow', { y: 20, opacity: 0, duration: 0.7 })
    .from(words, { y: 40, opacity: 0, filter: 'blur(8px)', duration: 1, stagger: 0.09 }, '-=0.4')
    .from('.hero .lead, .hero .btn-row', { y: 24, opacity: 0, duration: 0.8, stagger: 0.12 }, '-=0.5')
    .from('.scroll-hint', { opacity: 0, duration: 0.8 }, '-=0.3');
}

/* ---------- Morph partikel: uProgress = jumlah progres tiap transisi ---------- */
function sceneMorph(scene) {
  if (!scene) return;
  // Transisi i → i+1 berlangsung saat section tujuan masuk dari bawah viewport
  const transitions = [
    { trigger: '#problem', end: 'top 35%' }, // lattice → chaos
    { trigger: '#approach', end: 'top 10%' }, // chaos → layers
    { trigger: '#services', end: 'top 35%' }, // layers → network
    { trigger: '#proof', end: 'top 35%' }, // network → core
  ];
  const parts = transitions.map(() => 0);
  transitions.forEach((t, i) => {
    ScrollTrigger.create({
      trigger: t.trigger,
      start: 'top bottom',
      end: t.end,
      scrub: true,
      onUpdate: (self) => {
        parts[i] = self.progress;
        scene.setProgress(parts.reduce((a, b) => a + b, 0));
      },
    });
  });
}

/* ---------- Fade-up generik untuk elemen [data-reveal] ---------- */
function sectionReveals() {
  $$('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 40,
      opacity: 0,
      duration: 0.9,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
  // Grup kartu yang tidak punya animasi scrub sendiri
  ['.services-grid', '.proof-grid'].forEach((sel) => {
    const g = $(sel);
    gsap.from(g.children, {
      y: 50,
      opacity: 0,
      duration: 0.9,
      stagger: 0.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: g, start: 'top 85%', once: true },
    });
  });
}

/* ---------- PROBLEM: kartu "berantakan" → rapi saat scroll ---------- */
function problemCards() {
  const cards = $$('.problem-card');
  gsap.set(cards, {
    rotation: (i) => gsap.utils.random(-9, 9, 0.5),
    x: () => gsap.utils.random(-24, 24),
    y: () => gsap.utils.random(-30, 30),
  });
  gsap.to(cards, {
    rotation: 0,
    x: 0,
    y: 0,
    ease: 'power2.out',
    stagger: 0.08,
    scrollTrigger: { trigger: '#problem-grid', start: 'top 80%', end: 'center 45%', scrub: 1 },
  });
}

/* ---------- APPROACH: pin (desktop) + progress line terisi ---------- */
function approachSteps(scene) {
  const steps = $$('.step');
  const fill = $('.steps-fill');
  let active = -1;

  const apply = (p) => {
    // p 0..1 → langkah 0..4, garis terisi sampai dot langkah aktif
    gsap.set(fill, horizontal.matches ? { scaleX: p, scaleY: 1 } : { scaleY: p, scaleX: 1 });
    const idx = Math.min(4, Math.floor(p * 4 + 0.001));
    if (idx === active) return;
    active = idx;
    steps.forEach((s, i) => s.classList.toggle('is-active', i <= idx));
    scene?.setStep(idx);
  };

  const horizontal = matchMedia('(min-width: 900px)');
  const mm = gsap.matchMedia();

  mm.add('(min-width: 900px)', () => {
    apply(0);
    ScrollTrigger.create({
      trigger: '#approach',
      start: 'top top',
      end: '+=250%',
      pin: true,
      scrub: true,
      onUpdate: (self) => apply(self.progress),
    });
    return () => steps.forEach((s) => s.classList.remove('is-active'));
  });

  // Mobile: tanpa pin (layar kecil), garis vertikal terisi mengikuti scroll
  mm.add('(max-width: 899px)', () => {
    apply(0);
    ScrollTrigger.create({
      trigger: '.steps',
      start: 'top 70%',
      end: 'bottom 55%',
      scrub: true,
      onUpdate: (self) => apply(self.progress),
    });
    return () => steps.forEach((s) => s.classList.remove('is-active'));
  });
}

/* ---------- SERVICES: tilt 3D + glow mengikuti kursor ---------- */
function serviceCards() {
  if (!finePointer()) return;
  $$('.service-card').forEach((card) => {
    const rx = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const ry = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    gsap.set(card, { transformPerspective: 900 });

    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      ry((px - 0.5) * 14);
      rx(-(py - 0.5) * 14);
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    card.addEventListener('pointerleave', () => {
      rx(0);
      ry(0);
    });
  });
}

/* ---------- PROOF: slider before/after (input range, bisa dengan keyboard) ---------- */
function initCompareSliders() {
  $$('.compare').forEach((box) => {
    const input = $('input', box);
    const update = () => box.style.setProperty('--pos', `${input.value}%`);
    input.addEventListener('input', update);
    update();
  });
}

/* ---------- PROOF: angka metrik menghitung naik ---------- */
function metricCounters() {
  $$('[data-count]').forEach((el) => {
    const end = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    const state = { v: 0 };
    el.textContent = `0${suffix}`;
    ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      onEnter: () =>
        gsap.to(state, {
          v: end,
          duration: 1.8,
          ease: 'power2.out',
          onUpdate: () => (el.textContent = `${Math.round(state.v)}${suffix}`),
        }),
    });
  });
}

/* ---------- ENGAGEMENT: garis timeline tergambar saat scroll ---------- */
function engagementTimeline() {
  const stages = $$('.stage');
  gsap.set('.timeline-fill', { scaleY: 0 });
  ScrollTrigger.create({
    trigger: '#timeline',
    start: 'top 65%',
    end: 'bottom 60%',
    scrub: true,
    onUpdate: (self) => {
      gsap.set('.timeline-fill', { scaleY: self.progress });
      const idx = Math.min(3, Math.floor(self.progress * 3 + 0.05));
      stages.forEach((s, i) => s.classList.toggle('is-active', i <= idx));
    },
  });
}

/* ---------- FINAL CTA: core berdenyut lebih kuat ---------- */
function finalCta(scene) {
  if (!scene) return;
  const p = { v: 0.4 };
  ScrollTrigger.create({
    trigger: '#cta',
    start: 'top 70%',
    onEnter: () => gsap.to(p, { v: 1.6, duration: 1.5, onUpdate: () => scene.setPulse(p.v) }),
    onLeaveBack: () => gsap.to(p, { v: 0.4, duration: 1, onUpdate: () => scene.setPulse(p.v) }),
  });
}

/* ---------- Tombol CTA: efek magnetic ---------- */
function magneticButtons() {
  if (!finePointer()) return;
  $$('[data-magnetic]').forEach((btn) => {
    const label = $('span', btn);
    const bx = gsap.quickTo(btn, 'x', { duration: 0.4, ease: 'power3.out' });
    const by = gsap.quickTo(btn, 'y', { duration: 0.4, ease: 'power3.out' });
    const lx = gsap.quickTo(label, 'x', { duration: 0.4, ease: 'power3.out' });
    const ly = gsap.quickTo(label, 'y', { duration: 0.4, ease: 'power3.out' });
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      bx(dx * 0.3);
      by(dy * 0.4);
      lx(dx * 0.12);
      ly(dy * 0.15);
    });
    btn.addEventListener('pointerleave', () => [bx, by, lx, ly].forEach((f) => f(0)));
  });
}

/* ---------- Custom cursor halus (nonaktif di perangkat sentuh) ---------- */
function customCursor() {
  const ring = $('.cursor-ring');
  if (!ring || !finePointer()) return;
  ring.classList.add('is-on');
  const mx = gsap.quickTo(ring, 'x', { duration: 0.35, ease: 'power3.out' });
  const my = gsap.quickTo(ring, 'y', { duration: 0.35, ease: 'power3.out' });
  addEventListener('pointermove', (e) => {
    mx(e.clientX);
    my(e.clientY);
  });
  document.addEventListener('pointerover', (e) => {
    ring.classList.toggle('is-hover', !!e.target.closest('a, button, input, .service-card'));
  });
}

/* ---------- Navbar: lebih pekat setelah scroll ---------- */
function navState() {
  ScrollTrigger.create({
    start: 80,
    onToggle: (self) => $('#nav').style.setProperty('background', self.isActive ? 'rgba(7,8,12,.8)' : ''),
  });
}
