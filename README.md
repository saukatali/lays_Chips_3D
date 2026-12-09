# Lay's Crunch Lab — Interactive 3D Flavor & E-Commerce Experience

An interactive, single-canvas **3D web experience and full-stack concept store** built with **React**, **Vite**, **Three.js**, **GSAP + ScrollTrigger**, **Lenis**, **Express**, and **SQLite (`node:sqlite`)**.

![Lay's Crunch Lab — 3D Hero Carousel](./docs/screenshots/01-hero-carousel.png)

---

## About This Project

**Lay's Crunch Lab** recreates a cinematic product showcase where one persistent Three.js WebGL renderer runs cleanly behind responsive HTML/CSS layers, synchronizing scroll choreography, 3D pillow-bag geometry, flavor-specific ring shaders, product storytelling, interactive shop/bundle selection, and a server-verified checkout workflow.

### Key Highlights

- **Single Persistent WebGL Canvas (`src/three/Experience.js`)**: Shared Three.js scene driving the 4-stage preloader, curved 3D flavor arc carousel, scroll-scrubbed storytelling, and instanced chip particle storm without multiple WebGL contexts.
- **3D Flavor Carousel**: 9 customizable Lay's flavor bags arranged along a curved 3D arc with mouse drag, touch swipe, autoplay, arrow controls, zoom spin inspection, and dynamic ring-shader theme transitions.
- **Scroll-Triggered Product Storytelling (`Inside`)**: Pinned GSAP ScrollTrigger chapters (`01 The Bag`, `02 The Potato`, `03 The Crunch`, `04 The Flavor`) with camera choreography, animated hotspot callouts, and an instanced 3D **Chip Storm** transition.
- **Grab a Bag (`Shop`) & Shared Product Flight Animations**: Vibrant 9-card flavor wall with 3D-rendered bag cutouts, tilt lighting, hover garnishes, and synchronized GSAP `MotionPathPlugin` upward-lift flights directly into your 3-Pack.
- **Build Your 3 Pack & Selected Items Summary**: Interactive 3-slot green studio tray synchronized with Shop state, duplicate-flavor guard, bundle quantity stepper (`1`–`10`), per-item swap (`Change`) & remove controls, tabular INR subtotal/discount breakdown (`₹50`/bag, `₹120` 3-Pack bundle saving `₹30`), sticky desktop summary panel, and Checkout CTA.
- **The Rack (`Pick Your Crunch`)**: Minimalist cream studio chrome rail displaying all 9 flavors with number tags and spotlight cards.
- **Full-Stack Checkout & Razorpay Integration Architecture**: Express backend + SQLite (`WAL` mode + `BEGIN IMMEDIATE` transactions) performing authoritative server-side SKU/price calculation, Indian address & PIN validation, idempotent order creation, HMAC-SHA256 payment signature & raw webhook verification, and graceful handling when merchant Razorpay credentials are not yet configured.

---

## Screenshots

### Inside — 4-Chapter Product Storytelling
![Inside Product Storytelling](./docs/screenshots/02-inside-story.png)

### Shop — Grab a Bag Flavor Wall & Synchronized Meter
![Shop Flavor Wall](./docs/screenshots/03-shop-flavor-wall.png)

### Build Your 3 Pack — Interactive Slots & Selected Items Summary
![Build Your 3 Pack and Selected Items](./docs/screenshots/04-build-3-pack.png)

### Server-Verified Order Review & Checkout Workflow
![Checkout Order Review Modal](./docs/screenshots/05-checkout-order-review.png)

### The Rack — Studio Hardware Showcase
![The Rack Product Showcase](./docs/screenshots/06-the-rack.png)

### Mobile Experience (`390×844`)
<p align="center">
  <img src="./docs/screenshots/07-mobile-3pack.png" alt="Mobile Build Your 3 Pack and Selected Items" width="340" />
</p>

---

## Tech Stack

- **Frontend**: React 18, Vite 7, Three.js, GSAP (`ScrollTrigger` + `MotionPathPlugin`), Lenis smooth scrolling, modular CSS (`Archivo Variable`, `Inter`, `JetBrains Mono`, `Pacifico`)
- **Backend & Database**: Node.js 24, Express, native `node:sqlite` (transactional SQLite storage), `razorpay` SDK, `node:crypto` (`HMAC-SHA256` + `timingSafeEqual`)
- **Shared Pricing Contract**: [`shared/catalogPricing.js`](./shared/catalogPricing.js)

---

## Project Structure

```text
lays-website-3D/
├── docs/screenshots/          # Project screenshots displayed in README
├── shared/catalogPricing.js   # Shared catalog SKUs & INR formatting
├── server/
│   ├── app.js                 # Express app factory & SPA static serving
│   ├── index.js               # HTTP server entrypoint (:8787)
│   ├── config/env.js          # Mode guard (test/live) & optional shipping/GST rules
│   ├── db/database.js         # SQLite schema & transactional helpers
│   ├── routes/checkoutRoutes.js
│   ├── services/              # Authoritative pricing, Indian address validation, Razorpay HMAC
│   └── tests/checkout.test.js # API, HMAC, webhook idempotency & SQLite test suite
├── scripts/dev.mjs            # Runs Express backend & Vite dev server together
└── src/
    ├── components/            # Header, Preloader, CheckoutModal, WebGLFallback, Crosshairs
    ├── sections/              # Hero, Inside, ChipStorm, Shop, BuildPack, Rack
    ├── three/                 # Persistent WebGL Experience, bag/chip geometries, shaders
    ├── utils/                 # Shared GSAP upward-lift product flight utility
    └── styles/                # Modular responsive CSS stylesheets
```

---

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Configure optional environment variables (leave Razorpay keys blank until ready)
cp .env.example .env

# 3. Start both Vite frontend (:5173) and Express API server (:8787)
npm run dev
```

### Additional Commands

```bash
# Run automated backend checkout, HMAC signature, webhook & SQLite tests
npm run test:checkout

# Build frontend production bundle
npm run build
```

For full Razorpay merchant credential setup, webhook endpoint configuration, and shipping/GST tax environment variables, see [`RAZORPAY-SETUP.md`](./RAZORPAY-SETUP.md).
