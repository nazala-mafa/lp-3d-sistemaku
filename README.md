# Landing Page 3D — Sistem Bisnis, Digitalisasi & AI

Stack: Vite, Three.js, GSAP + ScrollTrigger, Lenis (tanpa framework).

## Menjalankan
```bash
npm install
npm run dev        # development
npm run build      # produksi → dist/
npm run preview
```
Dari nol: `npm create vite@latest` → `npm i three gsap lenis`, lalu salin file proyek ini.

## Struktur
- `index.html` — markup semantik 7 section + navbar + footer
- `style.css` — token desain, layout mobile-first, kartu glass
- `main.js` — entry: Lenis↔ScrollTrigger, lazy-load scene, fallback WebGL
- `scene.js` — partikel Three.js, morph 5 bentuk via `uProgress`
- `animations.js` — animasi GSAP, tilt, magnetic, cursor, counter

## Yang perlu diganti
- Nama brand "Sistemaku" (placeholder) di `index.html`
- Link CTA WhatsApp `wa.me/6280000000000` (atau Calendly)
- Studi kasus & metrik adalah **simulasi** (berbadge "Simulasi")

## Catatan
- Mobile ±2.200 partikel, desktop 6.000; pixel ratio maks 2; render berhenti saat tab tidak aktif.
- `prefers-reduced-motion`: tanpa Lenis/scrub/morph, scene statis, semua konten tampil.
- Tanpa WebGL: background gradient statis.
- Approach di-pin hanya di desktop (≥900px); di mobile garis vertikal terisi saat scroll.
