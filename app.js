/**
 * Susu Kambing At-Taufiq — 3D Scroll Storytelling Engine (Three.js)
 * Renders 5 chained WebP sequences (668 unique frames) on a responsive
 * PerspectiveCamera 3D plane locked to the original studio sky-blue backdrop,
 * with 5-tap GPU sharpening, 3D floating light particles, pointer parallax,
 * GPU sliding-window texture disposal, reversible scroll scrubbing, and
 * 4-variant SSOT product catalog powered by products.js.
 */

import * as THREE from 'three';
import {
  PRODUCTS,
  PRODUCT_FALLBACK_IMAGE,
  PRODUCT_PRICE,
  PRODUCT_VOLUME,
  formatRupiah,
} from './products.js';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const smoothstep = (e0, e1, x) => {
  const t = invLerp(e0, e1, x);
  return t * t * (3 - 2 * t);
};

const URL_PARAMS = new URLSearchParams(window.location.search);
const IS_SCREENSHOT = URL_PARAMS.get('screenshot') === '1';
const FORCED_P = URL_PARAMS.has('p') ? clamp(Number(URL_PARAMS.get('p')) || 0, 0, 1) : null;
const REDUCED_MOTION =
  URL_PARAMS.get('reducedMotion') === '1' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_COARSE_POINTER = window.matchMedia('(pointer: coarse)').matches;

const ASPECT_16_9 = 16 / 9;
const STUDIO_SKY_COLOR = 0x7cbdd7;
const WHATSAPP_NUMBER = '628131534739';

// 5 chained WebP sequences (at 24fps; skip 1 duplicate seam frame on clips 2..5)
const FLOW_CLIPS = [
  { name: '01-split', count: 120, startFrame: 1 },
  { name: '02-to-glass', count: 120, startFrame: 2 },
  { name: '03-pour-milk', count: 192, startFrame: 2 },
  { name: '04-fruit-splash', count: 132, startFrame: 2 },
  { name: '05-to-finale', count: 108, startFrame: 2 },
];

const FRAME_URLS = [];
const CLIP_ANCHORS = new Set([0]);
for (const clip of FLOW_CLIPS) {
  for (let f = clip.startFrame; f <= clip.count; f++) {
    const pad = String(f).padStart(4, '0');
    FRAME_URLS.push(`./assets/sequences/${clip.name}/frame_${pad}.webp`);
  }
  CLIP_ANCHORS.add(FRAME_URLS.length - 1);
}
const TOTAL_FRAMES = FRAME_URLS.length; // 668 unique seamless frames
// Upgrade exact Hero start and Finale/Close-Up end frames to crisp studio PNGs
FRAME_URLS[0] = './assets/keyframes-v2/01-hero-start.png';
FRAME_URLS[TOTAL_FRAMES - 1] = './assets/keyframes-v2/06-finale-end.png';

// DOM References
const loaderEl = document.getElementById('stage-loader');
const loaderStatusEl = document.getElementById('loader-status');
const cornerHeaderEl = document.getElementById('corner-header');
const heroSandwichEl = document.getElementById('hero-sandwich');
const heroScrollCueEl = document.getElementById('hero-scroll-cue');
const bgCanvas = document.getElementById('stage-bg-canvas');
const fgCanvas = document.getElementById('stage-front-canvas');
const fallbackEl = document.getElementById('webgl-fallback');
const scrollTrackEl = document.getElementById('scroll-track');
const menuSectionEl = document.getElementById('menu-section');
const beatEls = Array.from(document.querySelectorAll('.beat-copy'));

if (IS_SCREENSHOT && loaderEl) {
  loaderEl.style.display = 'none';
}

// ============================================================================
// SSOT Product Catalog Renderer & Interactive Order Dialog
// ============================================================================

function renderProductCatalog() {
  const gridEl = document.getElementById('product-grid');
  const variantSelect = document.getElementById('order-variant');

  if (gridEl) {
    gridEl.innerHTML = '';
    for (const product of PRODUCTS) {
      const card = document.createElement('article');
      card.className = 'product-card';

      const visual = document.createElement('div');
      visual.className = `product-card__visual ${product.accentClass}`;

      const img = document.createElement('img');
      img.src = product.image;
      img.alt = product.alt;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        if (img.dataset.fallbackApplied) return;
        img.dataset.fallbackApplied = '1';
        img.src = PRODUCT_FALLBACK_IMAGE;
      });
      visual.appendChild(img);

      const badge = document.createElement('span');
      badge.className = 'product-card__badge';
      badge.textContent = product.volume;
      visual.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'product-card__body';

      const title = document.createElement('h3');
      title.textContent = product.name;

      const desc = document.createElement('p');
      desc.textContent = product.description;

      const foot = document.createElement('div');
      foot.className = 'product-card__foot';

      const price = document.createElement('span');
      price.className = 'product-card__price';
      price.textContent = formatRupiah(product.price);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-card-order';
      btn.setAttribute('data-order-variant', product.id);
      btn.textContent = 'Pesan';

      foot.append(price, btn);
      body.append(title, desc, foot);
      card.append(visual, body);
      gridEl.appendChild(card);
    }
  }

  if (variantSelect) {
    variantSelect.innerHTML = '';
    for (const product of PRODUCTS) {
      const opt = document.createElement('option');
      opt.value = product.id;
      opt.textContent = `${product.name} (${product.volume} — ${formatRupiah(product.price)})`;
      variantSelect.appendChild(opt);
    }
  }
}

function setupInteractiveUI(onJumpToTop) {
  renderProductCatalog();

  const orderModal = document.getElementById('order-modal');
  const brandHome = document.getElementById('brand-home');
  const backToTop = document.getElementById('back-to-top');

  [brandHome, backToTop].forEach((link) => {
    if (!link) return;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const root = document.documentElement;
      const prevBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      if (typeof onJumpToTop === 'function') onJumpToTop();
      requestAnimationFrame(() => {
        root.style.scrollBehavior = prevBehavior;
      });
    });
  });

  document.querySelectorAll('[data-open-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-open-dialog');
      const dlg = document.getElementById(targetId);
      if (dlg && typeof dlg.showModal === 'function') {
        dlg.showModal();
      }
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg) dlg.close();
    });
  });

  if (orderModal) {
    orderModal.addEventListener('click', (e) => {
      if (e.target === orderModal) orderModal.close();
    });
  }

  const orderForm = document.getElementById('order-form');
  const variantSelect = document.getElementById('order-variant');
  const qtyInput = document.getElementById('order-qty');
  const totalEl = document.getElementById('order-total');
  const confirmationEl = document.getElementById('order-confirmation');
  const deliveryTabs = Array.from(document.querySelectorAll('[data-delivery-tab]'));
  const panelCirebon = document.getElementById('panel-cirebon');
  const panelLuarKota = document.getElementById('panel-luar-kota');
  const shareLocBtn = document.getElementById('btn-share-loc');
  const shareLocBadge = document.getElementById('share-loc-badge');
  const removeLocBtn = document.getElementById('btn-remove-loc');
  const shareLocError = document.getElementById('share-loc-error');

  const SHARE_LOC_DEFAULT_LABEL = '📍 Ambil Lokasi Saya (Share Loc)';
  const SHARE_LOC_LOADING_LABEL = 'Mencari lokasi...';
  const SHARE_LOC_DENIED_MSG = 'Izin lokasi ditolak, silakan ketik alamat manual di atas.';
  let shareLocUrl = '';

  function clearShareLoc() {
    shareLocUrl = '';
    if (shareLocBadge) shareLocBadge.hidden = true;
    if (shareLocError) {
      shareLocError.textContent = '';
      shareLocError.hidden = true;
    }
  }

  function showShareLocError(msg) {
    shareLocUrl = '';
    if (shareLocBadge) shareLocBadge.hidden = true;
    if (shareLocError) {
      shareLocError.textContent = msg;
      shareLocError.hidden = false;
    }
  }

  if (shareLocBtn) {
    shareLocBtn.addEventListener('click', () => {
      if (!('geolocation' in navigator)) {
        showShareLocError(SHARE_LOC_DENIED_MSG);
        return;
      }

      if (shareLocError) {
        shareLocError.textContent = '';
        shareLocError.hidden = true;
      }

      shareLocBtn.disabled = true;
      shareLocBtn.textContent = SHARE_LOC_LOADING_LABEL;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          shareLocUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
          shareLocBtn.disabled = false;
          shareLocBtn.textContent = SHARE_LOC_DEFAULT_LABEL;
          if (shareLocBadge) shareLocBadge.hidden = false;
          if (shareLocError) {
            shareLocError.textContent = '';
            shareLocError.hidden = true;
          }
        },
        () => {
          shareLocBtn.disabled = false;
          shareLocBtn.textContent = SHARE_LOC_DEFAULT_LABEL;
          showShareLocError(SHARE_LOC_DENIED_MSG);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        }
      );
    });
  }

  if (removeLocBtn) {
    removeLocBtn.addEventListener('click', () => {
      clearShareLoc();
    });
  }

  function activateDeliveryTab(tabKey) {
    deliveryTabs.forEach((tab) => {
      const isActive = tab.getAttribute('data-delivery-tab') === tabKey;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });
    if (panelCirebon) panelCirebon.hidden = tabKey !== 'cirebon';
    if (panelLuarKota) panelLuarKota.hidden = tabKey !== 'luar-kota';
  }

  deliveryTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.getAttribute('data-delivery-tab');
      if (key) activateDeliveryTab(key);
    });
  });

  function getSelectedProduct() {
    const id = variantSelect?.value;
    return PRODUCTS.find((item) => item.id === id) || PRODUCTS[0];
  }

  function updateOrderTotal() {
    if (!qtyInput || !totalEl) return 0;
    const product = getSelectedProduct();
    const unitPrice = product ? product.price : PRODUCT_PRICE;
    const qty = Math.max(1, Math.min(50, parseInt(qtyInput.value, 10) || 1));
    const total = unitPrice * qty;
    totalEl.textContent = formatRupiah(total);
    return total;
  }

  document.querySelectorAll('[data-order-variant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosenId = btn.getAttribute('data-order-variant');
      if (variantSelect && chosenId) variantSelect.value = chosenId;
      if (confirmationEl) confirmationEl.hidden = true;
      activateDeliveryTab('cirebon');
      updateOrderTotal();
      if (orderModal && typeof orderModal.showModal === 'function') {
        orderModal.showModal();
      }
    });
  });

  if (variantSelect) variantSelect.addEventListener('change', updateOrderTotal);
  if (qtyInput) qtyInput.addEventListener('input', updateOrderTotal);
  updateOrderTotal();

  if (orderForm && confirmationEl) {
    orderForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const total = updateOrderTotal();
      const product = getSelectedProduct();
      const qty = Math.max(1, Math.min(50, parseInt(qtyInput.value, 10) || 1));
      const customerName = document.getElementById('order-name')?.value.trim() || 'Pelanggan';
      const note = document.getElementById('order-note')?.value.trim() || '-';

      const messageLines = [
        'Halo Admin Susu Kambing At-Taufiq Cirebon, saya ingin memesan:',
        '',
        `Nama Pemesan: ${customerName}`,
        `Varian Rasa: ${product.name} (${PRODUCT_VOLUME})`,
        `Jumlah Botol: ${qty} botol`,
        `Total Harga: ${formatRupiah(total)}`,
        `Alamat / Catatan: ${note}`,
      ];
      if (shareLocUrl) {
        messageLines.push(`Lokasi GPS (Share Loc): ${shareLocUrl}`);
      }
      messageLines.push('', 'Terima kasih!');
      const message = messageLines.join('\n');

      const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');

      confirmationEl.innerHTML = '';
      const msg = document.createElement('span');
      msg.textContent = `Mengarahkan ke WhatsApp untuk pesanan ${qty}x ${product.name} (${formatRupiah(total)}). Jika tab WhatsApp tidak terbuka otomatis, `;
      const fallbackLink = document.createElement('a');
      fallbackLink.href = waUrl;
      fallbackLink.target = '_blank';
      fallbackLink.rel = 'noopener noreferrer';
      fallbackLink.className = 'order-confirmation__link';
      fallbackLink.textContent = 'klik di sini untuk membuka WhatsApp';
      confirmationEl.append(msg, fallbackLink, document.createTextNode('.'));
      confirmationEl.hidden = false;
    });
  }
}

// ============================================================================
// Locked Sky-Blue Studio Stage Shader (Zero Hue Shift, Pure 5-Tap Sharpening)
// ============================================================================

function createFlowStageMaterial() {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: false,
    uniforms: {
      uMap: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uSharpness: { value: 0.48 },
      uPortraitFit: { value: 0.0 },
      uPortraitScale: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec2 uTexelSize;
      uniform float uSharpness;
      uniform float uPortraitFit;
      uniform float uPortraitScale;
      varying vec2 vUv;

      void main() {
        // On portrait mobile/tablet Hero, fit the full 16:9 subject flush at bottom while extending seamless sky-blue upward
        vec2 fitUv = vec2(
          (vUv.x - 0.5) * uPortraitScale + 0.5,
          vUv.y * uPortraitScale
        );
        vec2 sampleUv = clamp(mix(vUv, fitUv, uPortraitFit), vec2(0.002), vec2(0.998));

        vec3 c = texture2D(uMap, sampleUv).rgb;

        // 5-tap GPU Contrast-Adaptive Sharpening (Unsharp Mask) for crisp bottle & label detail
        vec3 n = texture2D(uMap, clamp(sampleUv + vec2(0.0, uTexelSize.y), vec2(0.002), vec2(0.998))).rgb;
        vec3 s = texture2D(uMap, clamp(sampleUv - vec2(0.0, uTexelSize.y), vec2(0.002), vec2(0.998))).rgb;
        vec3 e = texture2D(uMap, clamp(sampleUv + vec2(uTexelSize.x, 0.0), vec2(0.002), vec2(0.998))).rgb;
        vec3 w = texture2D(uMap, clamp(sampleUv - vec2(uTexelSize.x, 0.0), vec2(0.002), vec2(0.998))).rgb;
        vec3 avg = 0.25 * (n + s + e + w);
        vec3 detail = clamp(c - avg, -0.14, 0.14);
        vec3 col = clamp(c + detail * uSharpness, 0.0, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createSparkleTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.4, size * 0.38, 1, size * 0.5, size * 0.5, size * 0.48);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.45, 'rgba(248, 252, 255, 0.5)');
  g.addColorStop(1.0, 'rgba(248, 252, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// Three.js Responsive 3D Stage with GPU Sliding-Window Memory Manager
// ============================================================================

class AtTaufiqStage {
  constructor() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.aspect = this.width / Math.max(1, this.height);

    // Hide unused second canvas cleanly
    if (fgCanvas) fgCanvas.style.display = 'none';

    this.renderer = new THREE.WebGLRenderer({
      canvas: bgCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: IS_SCREENSHOT,
    });
    const maxDpr = IS_SCREENSHOT ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(maxDpr);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(STUDIO_SKY_COLOR, 1);

    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, this.aspect, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    // Main 16:9 Sequence Plane
    this.videoMat = createFlowStageMaterial();
    this.videoMesh = new THREE.Mesh(new THREE.PlaneGeometry(ASPECT_16_9, 1), this.videoMat);
    this.videoMesh.position.set(0, 0, 0);
    this.scene.add(this.videoMesh);

    // Lightweight 3D floating dew/light particles in front of plane for subtle depth parallax
    this.buildParticles();

    // Sliding-window GPU texture cache
    this.loader = new THREE.TextureLoader();
    this.textures = new Map();
    this.loading = new Map();
    this.activeFrameIdx = -1;
    this.lastValidTexture = null;

    this.pointerTarget = { x: 0, y: 0 };
    this.pointerCurrent = { x: 0, y: 0 };
    this.scrollTarget = FORCED_P ?? 0;
    this.scrollCurrent = FORCED_P ?? 0;
  }

  buildParticles() {
    const count = 20;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + i * 0.8;
      const radius = 1.6 + ((i * 37) % 100) / 28;
      positions[i * 3] = Math.cos(angle) * radius * 1.45;
      positions[i * 3 + 1] = Math.sin(angle) * radius * 0.72;
      positions[i * 3 + 2] = 1.6 + ((i * 53) % 100) / 55;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.sparkleMat = new THREE.PointsMaterial({
      map: createSparkleTexture(),
      color: 0xffffff,
      size: 0.11,
      transparent: true,
      opacity: REDUCED_MOTION ? 0 : 0.34,
      depthWrite: false,
    });
    this.sparklePoints = new THREE.Points(geo, this.sparkleMat);
    this.sparklePoints.visible = !REDUCED_MOTION;
    this.scene.add(this.sparklePoints);
  }

  loadFrame(idx) {
    const i = clamp(Math.round(idx), 0, TOTAL_FRAMES - 1);
    if (this.textures.has(i)) return Promise.resolve(this.textures.get(i));
    if (this.loading.has(i)) return this.loading.get(i);

    const url = FRAME_URLS[i];
    const prom = new Promise((resolve) => {
      this.loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = false;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = this.maxAnisotropy;
          this.textures.set(i, tex);
          this.loading.delete(i);
          resolve(tex);
        },
        undefined,
        () => {
          this.loading.delete(i);
          resolve(null);
        }
      );
    });
    this.loading.set(i, prom);
    return prom;
  }

  manageWindow(centerIdx) {
    if (IS_SCREENSHOT) return;

    const prefetchAhead = 45;
    const prefetchBehind = 18;
    const disposeDist = 180;

    const lo = Math.max(0, centerIdx - prefetchBehind);
    const hi = Math.min(TOTAL_FRAMES - 1, centerIdx + prefetchAhead);
    for (let i = centerIdx; i <= hi; i++) {
      if (!this.textures.has(i) && !this.loading.has(i)) this.loadFrame(i);
    }
    for (let i = centerIdx - 1; i >= lo; i--) {
      if (!this.textures.has(i) && !this.loading.has(i)) this.loadFrame(i);
    }

    for (const [idx, tex] of this.textures.entries()) {
      if (CLIP_ANCHORS.has(idx)) continue;
      if (Math.abs(idx - centerIdx) > disposeDist) {
        tex.dispose();
        this.textures.delete(idx);
      }
    }
  }

  getNearestLoadedTexture(targetIdx) {
    if (this.textures.has(targetIdx)) return this.textures.get(targetIdx);
    for (let d = 1; d <= 60; d++) {
      if (targetIdx - d >= 0 && this.textures.has(targetIdx - d)) return this.textures.get(targetIdx - d);
      if (targetIdx + d < TOTAL_FRAMES && this.textures.has(targetIdx + d)) return this.textures.get(targetIdx + d);
    }
    return this.lastValidTexture || this.textures.get(0) || null;
  }

  resize() {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.aspect = this.width / this.height;
    const maxDpr = IS_SCREENSHOT ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(maxDpr);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
  }

  progressToFrameIndex(p) {
    const activeP = clamp(p / 0.82, 0, 1);
    return clamp(Math.round(activeP * (TOTAL_FRAMES - 1)), 0, TOTAL_FRAMES - 1);
  }

  applyState(p) {
    const isPortrait = this.aspect < 1.0;
    const isMobilePortrait = this.width < 640 && isPortrait;
    const px = REDUCED_MOTION || IS_SCREENSHOT || IS_COARSE_POINTER ? 0 : this.pointerCurrent.x;
    const py = REDUCED_MOTION || IS_SCREENSHOT || IS_COARSE_POINTER ? 0 : this.pointerCurrent.y;

    // 1. Update active sequence frame texture & exact texel size for GPU sharpening
    const frameIdx = this.progressToFrameIndex(p);
    this.manageWindow(frameIdx);
    const tex = this.getNearestLoadedTexture(frameIdx);
    if (tex) {
      this.lastValidTexture = tex;
      if (this.videoMat.uniforms.uMap.value !== tex) {
        this.videoMat.uniforms.uMap.value = tex;
        const tw = tex.image?.naturalWidth || tex.image?.width || 1280;
        const th = tex.image?.naturalHeight || tex.image?.height || 720;
        this.videoMat.uniforms.uTexelSize.value.set(1 / tw, 1 / th);
        this.activeFrameIdx = frameIdx;
      }
    }

    // 2. Finale Hero Close-Up progress (p = 0.89 .. 0.985)
    const closeUpT = smoothstep(0.89, 0.985, p);

    // 3. PerspectiveCamera & Responsive 16:9 Plane Framing (proportional across mobile, tablet, desktop)
    const camZ = 10.0;
    this.camera.position.set(px * 0.2, -py * 0.12, camZ);
    this.camera.lookAt(px * 0.05, -py * 0.03, 0);

    const visH = 2 * camZ * Math.tan((this.camera.fov * Math.PI) / 360);
    const visW = visH * this.aspect;
    const overscan = isPortrait ? 1.02 : 1.05;
    const baseCoverH = Math.max(visH, visW / ASPECT_16_9) * overscan;

    const closeUpZoomTarget = isMobilePortrait ? 1.06 : isPortrait ? 1.15 : 1.28;
    const closeUpZoom = lerp(1.0, closeUpZoomTarget, closeUpT);
    const coverH = baseCoverH * closeUpZoom;
    const coverW = coverH * ASPECT_16_9;

    let panX = 0;
    let panY = 0;
    let portraitFit = 0;
    let portraitScale = 1;

    if (isPortrait) {
      // Keep the 16:9 subject completely proportional on portrait mobile & tablet:
      // - Hero (p=0): fit goat cleanly at bottom while extending seamless sky-blue upward for Hero title
      // - Bottle scenes (p >= 0.20): center the bottle (located at x=66% of the 16:9 frame) horizontally
      const maxPanX = Math.max(0, (coverW - visW) * 0.5 - 0.02);
      const bottleCenterBias = smoothstep(0.20, 0.34, p);
      const desiredBottlePanX = Math.min(maxPanX, coverW * 0.16);
      panX = -bottleCenterBias * desiredBottlePanX;

      // On mobile portrait (< 640px), storytelling cards sit neatly at the bottom of the viewport,
      // so lift the bottle slightly upward while story copy is visible, keeping the whole bottle unobstructed.
      // On tablet portrait, storytelling copy sits at the top, so nudge the bottle gently lower.
      const storyActive = smoothstep(0.16, 0.30, p) * (1 - closeUpT);
      if (isMobilePortrait) {
        panY = storyActive * 0.42 + closeUpT * 0.04;
      } else {
        panY = -storyActive * 0.16 + closeUpT * 0.08;
      }

      portraitFit = 1 - smoothstep(0.08, 0.24, p);
      portraitScale = clamp((coverW / Math.max(0.01, visW)) * (isMobilePortrait ? 0.62 : 0.78), 1.0, 2.55);
    } else {
      // Desktop & Tablet Landscape:
      // Bottle sits cleanly on the right (x=66%) while narrative copy occupies the left pocket,
      // then glides smoothly to center during Finale Close-Up
      const maxPanX = Math.max(0, (coverW - visW) * 0.5);
      const targetFinalePan = Math.min(coverW * 0.155, maxPanX + coverW * 0.14);
      panX = -px * 0.15 - closeUpT * targetFinalePan;
      panY = py * 0.08 + closeUpT * coverH * 0.05;
    }

    this.videoMat.uniforms.uPortraitFit.value = portraitFit;
    this.videoMat.uniforms.uPortraitScale.value = portraitScale;
    this.videoMesh.scale.set(coverH, coverH, 1);
    this.videoMesh.position.set(panX, panY, 0);

    // 4. Subtle 3D floating light particles
    if (this.sparklePoints.visible) {
      this.sparklePoints.position.set(px * 0.5, py * 0.3 - p * 1.0, 0);
      this.sparkleMat.opacity = lerp(0.30, 0.42, closeUpT);
    }

    // 5. Hero Monumental Cover Title
    const heroFadeOut = 1 - smoothstep(0.025, 0.095, p);
    if (heroSandwichEl) {
      const titleDriftY = -smoothstep(0.0, 0.095, p) * 84;
      heroSandwichEl.style.opacity = String(heroFadeOut.toFixed(4));
      heroSandwichEl.style.transform = `translate3d(${(-px * 10).toFixed(1)}px, ${(titleDriftY - py * 6).toFixed(1)}px, 0)`;
      heroSandwichEl.style.visibility = heroFadeOut > 0.01 ? 'visible' : 'hidden';
    }

    // 5b. Minimalist Hero Scroll Cue (fades out immediately as user scrolls down)
    if (heroScrollCueEl) {
      const cueAlpha = 1 - smoothstep(0.001, 0.022, p);
      const cueDriftY = smoothstep(0.0, 0.022, p) * 10;
      heroScrollCueEl.style.opacity = String(cueAlpha.toFixed(4));
      heroScrollCueEl.style.transform = `translate3d(-50%, ${cueDriftY.toFixed(1)}px, 0)`;
      heroScrollCueEl.style.visibility = cueAlpha > 0.01 ? 'visible' : 'hidden';
    }

    // 6. Corner Header (hidden at p = 0, frosted sky-blue glass over stage, crisp white over catalog)
    if (cornerHeaderEl) {
      const showHeader = p >= 0.05;
      const overMenu =
        !IS_SCREENSHOT &&
        menuSectionEl &&
        menuSectionEl.getBoundingClientRect().top <= 96;
      cornerHeaderEl.classList.toggle('is-visible', showHeader || overMenu);
      cornerHeaderEl.classList.toggle('is-over-menu', Boolean(overMenu));
      cornerHeaderEl.classList.toggle('is-over-stage', !overMenu);
      if (showHeader || overMenu) {
        cornerHeaderEl.removeAttribute('inert');
      } else {
        cornerHeaderEl.setAttribute('inert', '');
      }
    }

    // 7. Narrative HTML DOM Beat Copy Windows synced to the 5 clips + Finale Close-Up
    const beatWindows = {
      1: [0.00, 0.00, 0.035, 0.09], // Hero Tagline
      2: [0.12, 0.16, 0.23, 0.28],  // Beat 2: Perahan Segar (01-split end)
      3: [0.30, 0.34, 0.40, 0.45],  // Beat 3: Botol Steril 200 ml (02-to-glass end)
      4: [0.47, 0.51, 0.57, 0.62],  // Beat 4: Penuangan Susu (03-pour-milk peak)
      5: [0.64, 0.68, 0.74, 0.78],  // Beat 5: Pasteurisasi & Segel (04-fruit-splash peak)
      6: [0.80, 0.83, 0.88, 0.915], // Beat 6: Finale Botol At-Taufiq
    };

    for (const el of beatEls) {
      const id = Number(el.dataset.beat);
      const [in0, in1, out0, out1] = beatWindows[id];
      let alpha = 1;
      if (id === 1) {
        alpha = 1 - smoothstep(out0, out1, p);
      } else {
        alpha = smoothstep(in0, in1, p) * (1 - smoothstep(out0, out1, p));
      }

      const visible = alpha > 0.015;
      el.hidden = !visible;
      if (visible) {
        const yOffset =
          id === 1
            ? -smoothstep(out0, out1, p) * 24
            : (1 - smoothstep(in0, in1, p)) * 20 - smoothstep(out0, out1, p) * 16;
        el.style.opacity = String(alpha.toFixed(4));
        if (id === 1) {
          el.style.transform = `translate3d(-50%, ${yOffset.toFixed(1)}px, 0)`;
        } else {
          el.style.transform = `translate3d(0, ${yOffset.toFixed(1)}px, 0)`;
        }
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  jumpToTop() {
    this.scrollTarget = 0;
    this.scrollCurrent = 0;
    this.applyState(0);
    this.render();
  }
}

// ============================================================================
// Boot Sequence
// ============================================================================

async function boot() {
  let stage = null;
  setupInteractiveUI(() => {
    if (stage) stage.jumpToTop();
  });

  try {
    stage = new AtTaufiqStage();
  } catch (err) {
    console.warn('WebGL unavailable, switching to static fallback:', err);
    if (fallbackEl) fallbackEl.hidden = false;
    if (loaderEl) loaderEl.classList.add('is-ready');
    document.body.id = 'screenshot-ready';
    return;
  }

  const getScrollProgress = () => {
    if (FORCED_P !== null) return FORCED_P;
    const trackRange = scrollTrackEl
      ? Math.max(1, scrollTrackEl.offsetHeight - window.innerHeight)
      : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / trackRange, 0, 1);
  };

  const initialP = getScrollProgress();
  const initialIdx = stage.progressToFrameIndex(initialP);
  if (loaderStatusEl) loaderStatusEl.textContent = 'Menyiapkan animasi 60fps...';

  await Promise.race([
    stage.loadFrame(initialIdx),
    new Promise((r) => setTimeout(r, 8000)),
  ]);

  stage.scrollTarget = initialP;
  stage.scrollCurrent = initialP;
  stage.applyState(initialP);
  stage.render();

  if (loaderEl) {
    if (IS_SCREENSHOT) {
      loaderEl.style.display = 'none';
    } else {
      loaderEl.classList.add('is-ready');
    }
  }

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  stage.applyState(initialP);
  stage.render();
  document.body.id = 'screenshot-ready';

  if (IS_SCREENSHOT) {
    return;
  }

  // Warm-load clip anchors & early Beat 1 frames after initial paint
  for (const anchor of CLIP_ANCHORS) {
    if (anchor > 0) stage.loadFrame(anchor);
  }
  for (let i = 1; i <= 36; i++) {
    stage.loadFrame(i);
  }

  window.addEventListener(
    'scroll',
    () => {
      stage.scrollTarget = getScrollProgress();
    },
    { passive: true }
  );

  if (!IS_COARSE_POINTER && !REDUCED_MOTION) {
    window.addEventListener(
      'pointermove',
      (e) => {
        stage.pointerTarget.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        stage.pointerTarget.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      },
      { passive: true }
    );
  }

  let resizeTimer = null;
  const handleResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      stage.resize();
      stage.scrollTarget = getScrollProgress();
      stage.applyState(stage.scrollCurrent);
      stage.render();
    }, 60);
  };
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  const MAX_SCROLL_VEL = 0.24;
  let lastNow = performance.now();

  function tick(now) {
    const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
    lastNow = now;

    if (REDUCED_MOTION) {
      stage.scrollCurrent = stage.scrollTarget;
      stage.pointerCurrent.x = 0;
      stage.pointerCurrent.y = 0;
    } else {
      const smoothFactor = 1 - Math.exp(-8.5 * dt);
      const desiredDelta = (stage.scrollTarget - stage.scrollCurrent) * smoothFactor;
      const maxStep = MAX_SCROLL_VEL * dt;
      const clampedDelta = clamp(desiredDelta, -maxStep, maxStep);
      stage.scrollCurrent += clampedDelta;

      if (Math.abs(stage.scrollCurrent - stage.scrollTarget) < 0.00012) {
        stage.scrollCurrent = stage.scrollTarget;
      }

      const ptrFactor = 1 - Math.exp(-6.0 * dt);
      stage.pointerCurrent.x = lerp(stage.pointerCurrent.x, stage.pointerTarget.x, ptrFactor);
      stage.pointerCurrent.y = lerp(stage.pointerCurrent.y, stage.pointerTarget.y, ptrFactor);
    }

    stage.applyState(stage.scrollCurrent);
    stage.render();
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

boot();
