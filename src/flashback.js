// Flashback — replays how the visitor's behaviour became the final artwork.
//
//   1. "Tu recorrido entre las burbujas"  — the recorded cursor path, replayed in compressed time
//   2. "El ritmo de tu escritura"          — key-frequency heat on a QWERTY grid + rhythm line
//                                            (never the typed text: no characters in typed order)
//   3. "Tu perfil"                         — the four behaviour axes that seed the painting
//   4. "Cómo se convierte en tu obra"      — inputs morph into the composition's elements
//
// playFlashback(...) → Promise<{ skipped: boolean }>. Skippable with the button, Esc, Enter or Space.
import { clamp } from './utils.js';
import { drawLayer } from './renderService.js';
import { letterColorIndex, detectPauses, BRAND_HEX } from './compositionService.js';
import { CISNES_OPTIONS } from './cisnesProfile.js';

const BG = '#0f1218';
const TEAL = '#00adc8';
const RED = '#e7503b';
const QWERTY_ROWS = ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm'];
const BURST_MS = 180;
// recap chapters (mouse, keys, profile, answers) play at this fraction of their base length
const RECAP_PACE = 0.6;
// the painting is fully built at this fraction of the transformation chapter; the rest holds it
const ART_DONE = 0.9;
// the spoken narration in Podcast.wav ends at 1:14; the music after it is not part of the flashback
const NARRATION_SPOKEN_MS = 74000;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

/**
 * @param {object} o
 * @param {HTMLElement} o.overlay       #flashback-overlay
 * @param {object} o.data               merged { mouseEvents, keyEvents } in composition space
 * @param {Array}  o.sources            [{ experience, mouseEvents, keyEvents }]
 * @param {object} o.features           analyzeBehavior(data)
 * @param {object} o.profile            computeBehaviorProfile(features)
 * @param {object} o.composition        generateComposition(...)
 * @param {HTMLAudioElement} [o.narration] narration the chapters are stretched to match
 */
export async function playFlashback({ overlay, data, sources, features, profile, composition, narration = null }) {
  const canvas = overlay.querySelector('.flashback-canvas');
  const chapterEl = overlay.querySelector('.flashback-chapter');
  const titleEl = overlay.querySelector('.flashback-title');
  const captionEl = overlay.querySelector('.flashback-caption');
  const statsEl = overlay.querySelector('.flashback-stats');
  const skipBtn = overlay.querySelector('.flashback-skip');
  const audioBtn = overlay.querySelector('.flashback-audio');
  const fileMs = narration ? await narrationDurationMs(narration) : null;
  const narrationTotalMs = fileMs ? Math.min(fileMs, NARRATION_SPOKEN_MS) : null;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let vw = 0;
  let vh = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const mouse = prepareMouse(data.mouseEvents);
  const keys = prepareKeys(data.keyEvents);
  const mouseNames = sourceNames(sources, 'mouseEvents');
  const keyNames = sourceNames(sources, 'keyEvents');

  const chapters = [];
  if (mouse) {
    chapters.push({
      number: 'Capítulo 1',
      title: 'Tu recorrido entre las burbujas',
      caption: `Cada movimiento del mouse en ${mouseNames} quedó registrado.`,
      duration: 7500,
      draw: (t) => drawMouseChapter(t)
    });
  }
  if (keys) {
    chapters.push({
      number: `Capítulo ${chapters.length + 1}`,
      title: 'El ritmo de tu escritura',
      caption: `En ${keyNames} no guardamos lo que escribiste: sólo qué letras usaste y a qué ritmo.`,
      duration: 7500,
      draw: (t) => drawKeysChapter(t)
    });
  }
  chapters.push({
    number: `Capítulo ${chapters.length + 1}`,
    title: 'Tu perfil',
    caption: 'Todo tu comportamiento se resume en cuatro fuerzas.',
    duration: 5000,
    draw: (t) => drawProfileChapter(t)
  });
  const answers = answersFromSources(sources);
  if (answers.length) {
    chapters.push({
      number: `Capítulo ${chapters.length + 1}`,
      title: 'Lo que elegiste ver',
      caption: 'Las imágenes que reconociste en la hoja también cambiaron la obra.',
      duration: 7000,
      draw: (t) => drawAnswersChapter(t, answers)
    });
  }
  chapters.push({
    number: `Capítulo ${chapters.length + 1}`,
    title: 'Cómo se convierte en tu obra',
    caption: 'Sobre una tela en blanco…',
    duration: 11000,
    draw: (t) => drawTransformChapter(t)
  });

  // The narration is the clock. The recap chapters run at a brisk pace, and the transformation
  // chapter takes whatever is left of the narration, so the painting is finished when it ends.
  if (narrationTotalMs) {
    const transform = chapters[chapters.length - 1];
    const recap = chapters.slice(0, -1);
    recap.forEach((c) => { c.duration = Math.round(c.duration * RECAP_PACE); });
    const recapTotal = recap.reduce((sum, c) => sum + c.duration, 0);
    transform.duration = Math.max(Math.round(transform.duration * 0.6), Math.round(narrationTotalMs - recapTotal));
  }

  // ---- chapter 1: mouse -------------------------------------------------
  function compFit() {
    // keep clear of the title above and the caption + stats below
    const top = Math.max(vh * 0.17, 110);
    const bottom = Math.max(vh * 0.2, 130);
    const s = Math.min((vw * 0.9) / composition.width, (vh - top - bottom) / composition.height);
    return {
      s,
      ox: (vw - composition.width * s) / 2,
      oy: top + (vh - top - bottom - composition.height * s) / 2
    };
  }

  function drawMouseChapter(t) {
    const { s, ox, oy } = compFit();
    const playT = reduced ? 1 : span(t, 0.04, 0.86);
    const eventTime = mouse.start + playT * mouse.duration;
    let idx = mouse.points.findIndex((p) => p.timestamp > eventTime);
    if (idx === -1) idx = mouse.points.length;

    // stage frame
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, composition.width * s, composition.height * s);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    const step = 40 * s + 12;
    for (let x = ox + step / 2; x < ox + composition.width * s; x += step) {
      for (let y = oy + step / 2; y < oy + composition.height * s; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    const P = (p) => ({ x: ox + p.x * s, y: oy + p.y * s });
    // full trail so far
    if (idx > 1) {
      ctx.strokeStyle = 'rgba(0, 173, 200, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < idx; i += 1) {
        const q = P(mouse.points[i]);
        if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
      }
      ctx.stroke();
      // bright recent tail
      const tailStart = Math.max(0, idx - 30);
      for (let i = tailStart + 1; i < idx; i += 1) {
        const a = P(mouse.points[i - 1]);
        const b = P(mouse.points[i]);
        const k = (i - tailStart) / (idx - tailStart);
        ctx.strokeStyle = `rgba(0, 173, 200, ${0.3 + k * 0.7})`;
        ctx.lineWidth = 1.5 + k * 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // pauses already passed
    mouse.pauses.forEach((pause) => {
      if (pause.timestamp > eventTime) return;
      const age = reduced ? 1 : clamp((eventTime - pause.timestamp) / (mouse.duration * 0.06 + 1), 0, 1);
      const q = P(pause);
      ctx.strokeStyle = `rgba(245, 181, 63, ${0.9 - age * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 6 + age * 16, 0, Math.PI * 2);
      ctx.stroke();
    });

    // cursor
    const cur = P(mouse.points[Math.max(0, Math.min(idx, mouse.points.length) - 1)]);
    const glow = ctx.createRadialGradient(cur.x, cur.y, 0, cur.x, cur.y, 28);
    glow.addColorStop(0, 'rgba(0, 173, 200, 0.9)');
    glow.addColorStop(1, 'rgba(0, 173, 200, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cur.x, cur.y, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cur.x, cur.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const passedPauses = mouse.pauses.filter((p) => p.timestamp <= eventTime).length;
    const dist = mouse.cumulative[Math.max(0, idx - 1)] || 0;
    setStats([
      ['Distancia', `${Math.round(dist).toLocaleString('es')} px`],
      ['Pausas', passedPauses],
      ['Giros bruscos', Math.round((composition.lineage.turns.length || 0) * playT)]
    ]);
  }

  // ---- chapter 2: keys --------------------------------------------------
  function keyboardLayout() {
    const kbW = Math.min(vw * 0.72, 920);
    const key = kbW / 10.6;
    const top = vh * 0.5;
    const layout = {};
    QWERTY_ROWS.forEach((row, r) => {
      const rowW = row.length * key;
      const left = (vw - rowW) / 2 + r * key * 0.25;
      [...row].forEach((ch, c) => {
        layout[ch] = { x: left + c * key + key / 2, y: top + r * key * 1.08 + key / 2, size: key * 0.88 };
      });
    });
    return layout;
  }

  function drawKeysChapter(t) {
    const layout = keyboardLayout();
    const usage = features.keyboard.keyUsage || {};
    const max = Math.max(1, ...Object.values(usage));
    const grow = reduced ? 1 : ease(span(t, 0.08, 0.8));
    const playT = reduced ? 1 : span(t, 0.04, 0.86);
    const eventTime = keys.start + playT * keys.duration;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    Object.entries(layout).forEach(([ch, k]) => {
      const count = usage[ch] || 0;
      const heat = (count / max) * grow;
      const half = k.size / 2;
      roundRect(ctx, k.x - half, k.y - half, k.size, k.size, k.size * 0.18);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      if (heat > 0) {
        ctx.globalAlpha = 0.25 + heat * 0.75;
        ctx.fillStyle = BRAND_HEX[letterColorIndex(ch)];
        roundRect(ctx, k.x - half, k.y - half, k.size, k.size, k.size * 0.18);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      roundRect(ctx, k.x - half, k.y - half, k.size, k.size, k.size * 0.18);
      ctx.stroke();
      ctx.fillStyle = heat > 0 ? '#fff' : 'rgba(255,255,255,0.35)';
      ctx.font = `600 ${Math.round(k.size * 0.34)}px Poppins, Inter, sans-serif`;
      ctx.fillText(ch.toUpperCase(), k.x, k.y - (count ? k.size * 0.08 : 0));
      if (count && grow > 0.05) {
        ctx.font = `500 ${Math.round(k.size * 0.2)}px Poppins, Inter, sans-serif`;
        ctx.fillText(String(Math.round(count * grow)), k.x, k.y + k.size * 0.26);
      }
    });

    // rhythm line (ECG): one spike per key press, spaced by the real intervals
    const lineY = vh * 0.33;
    const left = vw * 0.12;
    const right = vw * 0.88;
    const windowMs = Math.max(4000, keys.duration / 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, lineY);
    ctx.lineTo(right, lineY);
    ctx.stroke();
    ctx.lineWidth = 2;
    let pressed = 0;
    let bursts = 0;
    keys.times.forEach((time, i) => {
      if (time > eventTime) return;
      pressed += 1;
      const burst = i > 0 && time - keys.times[i - 1] < BURST_MS;
      if (burst) bursts += 1;
      const age = eventTime - time;
      if (age > windowMs) return;
      const x = right - (age / windowMs) * (right - left);
      const h = burst ? 46 : 24;
      ctx.strokeStyle = burst ? RED : TEAL;
      ctx.globalAlpha = 1 - (age / windowMs) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - 4, lineY);
      ctx.lineTo(x, lineY - h);
      ctx.lineTo(x + 4, lineY + h * 0.35);
      ctx.lineTo(x + 7, lineY);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 13px Poppins, Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ritmo', left, lineY - 62);
    ctx.fillStyle = RED;
    ctx.fillText('● ráfaga (< 0,18 s)', left + 60, lineY - 62);
    ctx.restore();

    setStats([
      ['Pulsaciones', pressed],
      ['Ritmo', `${Math.round(features.keyboard.bpm)} ppm`],
      ['Ráfagas', `${pressed > 1 ? Math.round((bursts / (pressed - 1)) * 100) : 0}%`]
    ]);
  }

  // ---- chapter 3: profile -----------------------------------------------
  const AXES = [
    ['energy', 'Energía', 'velocidad del mouse + ritmo al escribir', TEAL],
    ['stability', 'Estabilidad', 'regularidad entre tecla y tecla', '#4773fc'],
    ['impulsiveness', 'Impulsividad', 'aceleraciones + ráfagas de teclas', RED],
    ['exploration', 'Exploración', 'área recorrida + cantidad de teclas', '#f4c153']
  ];

  function drawProfileChapter(t) {
    const w = Math.min(vw * 0.6, 720);
    const left = (vw - w) / 2;
    const top = vh * 0.3;
    const gap = Math.min(vh * 0.12, 96);
    ctx.save();
    AXES.forEach(([key, label, hint, color], i) => {
      const k = reduced ? 1 : ease(span(t, 0.05 + i * 0.12, 0.4 + i * 0.12));
      const value = clamp(profile[key] || 0, 0, 1);
      const y = top + i * gap;
      ctx.fillStyle = '#fff';
      ctx.font = '600 20px Poppins, Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(label, left, y);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '400 14px Poppins, Inter, sans-serif';
      ctx.fillText(hint, left + 170, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = '600 18px Poppins, Inter, sans-serif';
      ctx.fillText(`${Math.round(value * 100 * k)}%`, left + w, y);
      roundRect(ctx, left, y + 12, w, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      if (value * k > 0) {
        roundRect(ctx, left, y + 12, Math.max(10, w * value * k), 10, 5);
        ctx.fillStyle = color;
        ctx.fill();
      }
    });
    ctx.restore();
    setStats([]);
  }

  // ---- answers (cisnes): the images the visitor picked and what they did ----
  function drawAnswersChapter(t, list) {
    setStats([]);
    const top = Math.max(vh * 0.28, 170);
    const cardH = Math.min(360, vh * 0.78 - top - 70);
    const cardW = cardH / 1.42; // A5 portrait ratio of the sheet images
    const gap = 40;
    const total = list.length * cardW + (list.length - 1) * gap;
    const left = (vw - total) / 2;
    ctx.save();
    list.forEach((answer, i) => {
      const k = reduced ? 1 : ease(span(t, 0.05 + i * 0.15, 0.4 + i * 0.15));
      const x = left + i * (cardW + gap);
      ctx.globalAlpha = k;
      if (answer.image.complete && answer.image.naturalWidth) {
        ctx.drawImage(answer.image, x, top, cardW, cardH);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, top, cardW, cardH);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#fff';
      ctx.font = '600 18px Poppins, Inter, sans-serif';
      ctx.fillText(answer.label, x + cardW / 2, top + cardH + 30);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '400 14px Poppins, Inter, sans-serif';
      ctx.fillText(answer.effect, x + cardW / 2, top + cardH + 54);
    });
    ctx.restore();
  }

  // ---- chapter 4: transformation ---------------------------------------
  const STAGES = [
    // [layer, from, to]
    ['fields', 0.04, 0.16],
    ['circles', 0.22, 0.42],
    ['grids', 0.34, 0.46],
    ['planes', 0.38, 0.52],
    ['lines', 0.5, 0.64],
    ['arcs', 0.56, 0.66],
    ['gesture', 0.6, 0.76],
    ['halos', 0.74, 0.84],
    ['zigzags', 0.84, 0.9],
    ['details', 0.86, 0.94],
    ['logo', 0.9, 0.95],
    ['grain', 0.93, 0.97]
  ];

  const topLetters = composition.circles.filter((c) => c.letter).slice(0, 3);
  const letterCaption = topLetters.length
    ? `Tus letras más usadas se vuelven círculos: ${topLetters.map((c) => `«${c.letter.toUpperCase()}» → ${c.colorName}`).join(', ')}.`
    : 'Sin letras registradas, los círculos nacen de tu perfil.';
  const CAPTIONS = [
    [0, 'Sobre una tela en blanco, tus letras tiñen el fondo…'],
    [0.18, letterCaption],
    [0.46, 'Tus giros bruscos con el mouse trazan las líneas rectas.'],
    [0.6, 'Tu recorrido se convierte en el trazo negro.'],
    [0.73, composition.halos.length ? 'Donde te detuviste, nacen halos de color.' : 'Tu energía define los contrastes.'],
    [0.85, 'Tu ritmo deja zigzags y detalles. Ésta es tu obra.']
  ];

  function drawTransformChapter(t) {
    const u = reduced ? 1 : clamp(t / ART_DONE, 0, 1);
    const { s, ox, oy } = compFit();
    const layout = keyboardLayout();

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.rect(0, 0, composition.width, composition.height);
    ctx.clip();
    drawLayer(ctx, composition, 'ground', 1);
    STAGES.forEach(([layer, a, b]) => drawLayer(ctx, composition, layer, ease(span(u, a, b))));

    // raw cursor path fading into the gesture
    const rawAlpha = span(u, 0.42, 0.6) * (1 - span(u, 0.62, 0.78));
    if (rawAlpha > 0 && composition.lineage.mousePath.length > 1) {
      ctx.strokeStyle = `rgba(0, 173, 200, ${rawAlpha * 0.9})`;
      ctx.lineWidth = 2 / s;
      ctx.beginPath();
      composition.lineage.mousePath.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    // turn markers where the straight lines are anchored
    const turnAlpha = span(u, 0.46, 0.52) * (1 - span(u, 0.64, 0.7));
    if (turnAlpha > 0) {
      ctx.strokeStyle = `rgba(231, 80, 59, ${turnAlpha})`;
      ctx.lineWidth = 2.5 / s;
      composition.lines.forEach((line) => {
        if (!line.anchor) return;
        ctx.beginPath();
        ctx.arc(line.anchor.x, line.anchor.y, 10 / s, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    ctx.restore();

    // dark curtain over the canvas at the very start
    const curtain = 1 - span(u, 0, 0.08);
    if (curtain > 0) {
      ctx.fillStyle = `rgba(15, 18, 24, ${curtain})`;
      ctx.fillRect(ox, oy, composition.width * s, composition.height * s);
    }

    // letters flying from their keys to their circles
    const fly = span(u, 0.14, 0.32);
    const bloom = span(u, 0.3, 0.38);
    if (fly > 0 && bloom < 1) {
      topLetters.forEach((circle, i) => {
        const from = layout[circle.letter] || { x: vw / 2, y: vh * 0.6 };
        const to = { x: ox + circle.x * s, y: oy + circle.y * s };
        const k = ease(clamp(fly * 1.2 - i * 0.1, 0, 1));
        const x = from.x + (to.x - from.x) * k;
        const y = from.y + (to.y - from.y) * k - Math.sin(Math.PI * k) * vh * 0.12;
        const r = 18 + k * 6;
        ctx.save();
        ctx.globalAlpha = 1 - bloom;
        ctx.fillStyle = BRAND_HEX[letterColorIndex(circle.letter)];
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `700 ${Math.round(r)}px Poppins, Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(circle.letter.toUpperCase(), x, y + 1);
        ctx.restore();
      });
    }

    let caption = CAPTIONS[0][1];
    CAPTIONS.forEach(([at, text]) => { if (u >= at) caption = text; });
    setCaption(caption);
    setStats([]);
  }

  // ---- DOM helpers ------------------------------------------------------
  let lastStats = '';
  function setStats(items) {
    const key = JSON.stringify(items);
    if (key === lastStats) return;
    lastStats = key;
    statsEl.replaceChildren(...items.map(([label, value]) => {
      const item = document.createElement('div');
      item.className = 'flashback-stat';
      const v = document.createElement('strong');
      v.textContent = String(value);
      const l = document.createElement('span');
      l.textContent = label;
      item.append(v, l);
      return item;
    }));
  }

  let lastCaption = '';
  function setCaption(text) {
    if (text === lastCaption) return;
    lastCaption = text;
    captionEl.classList.remove('is-in');
    // restart the fade-in
    void captionEl.offsetWidth;
    captionEl.textContent = text;
    captionEl.classList.add('is-in');
  }

  function startChapter(chapter) {
    chapterEl.textContent = chapter.number;
    titleEl.textContent = chapter.title;
    titleEl.classList.remove('is-in');
    void titleEl.offsetWidth;
    titleEl.classList.add('is-in');
    lastCaption = '';
    setCaption(chapter.caption);
  }

  // ---- timeline ---------------------------------------------------------
  return new Promise((resolve) => {
    let index = 0;
    let chapterStart = 0;
    let raf = 0;
    let started = false;
    let finished = false;

    const finish = (skipped) => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      if (narration) narration.pause();
      if (audioBtn) audioBtn.classList.add('hidden');
      window.removeEventListener('resize', resize);
      document.removeEventListener('keydown', onKey, true);
      skipBtn.removeEventListener('click', onSkip);
      if (audioBtn) audioBtn.removeEventListener('click', onAudioClick);
      resolve({ skipped });
    };
    const onSkip = () => finish(true);
    const onKey = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        finish(true);
      }
    };

    // The timeline starts only once the narration is actually playing, so the two stay in sync.
    // With narration, the audio's own clock drives the chapters, so they cannot drift from it.
    const clock = () => (narration ? narration.currentTime * 1000 : performance.now());
    const begin = () => {
      if (started || finished) return;
      started = true;
      if (audioBtn) audioBtn.classList.add('hidden');
      chapterStart = clock();
      startChapter(chapters[0]);
      raf = requestAnimationFrame(frame);
    };
    const onAudioClick = () => {
      narration.play().then(begin, begin);
    };

    window.addEventListener('resize', resize);
    document.addEventListener('keydown', onKey, true);
    skipBtn.addEventListener('click', onSkip);

    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('is-visible'));

    const frame = (now) => {
      if (finished) return;
      const chapter = chapters[index];
      const duration = chapter.duration;
      const nowMs = clock();
      const t = clamp((nowMs - chapterStart) / duration, 0, 1);

      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, vw, vh);
      chapter.draw(t);

      // fade between chapters (the last one ends on the full painting, no fade)
      const isLast = index === chapters.length - 1;
      const fadeIn = 1 - span(t, 0, 0.06);
      const fadeOut = isLast ? 0 : span(t, 0.94, 1);
      const veil = Math.max(fadeIn, fadeOut);
      if (veil > 0 && !reduced) {
        ctx.fillStyle = `rgba(15, 18, 24, ${veil})`;
        ctx.fillRect(0, 0, vw, vh);
      }

      if (t >= 1) {
        index += 1;
        if (index >= chapters.length) {
          finish(false);
          return;
        }
        chapterStart = nowMs;
        startChapter(chapters[index]);
      }
      // spoken narration over (or cut short): the painting is complete, end the flashback
      if (narrationTotalMs && (narration.ended || nowMs >= narrationTotalMs)) {
        finish(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    if (narration) {
      narration.currentTime = 0;
      narration.play().then(begin, () => {
        // browsers may block sound until the visitor interacts with the page
        if (audioBtn) {
          audioBtn.classList.remove('hidden');
          audioBtn.addEventListener('click', onAudioClick);
        } else {
          begin();
        }
      });
    } else {
      begin();
    }
  });
}

/** Resolves with the narration's length in ms once its metadata is known (null if unavailable). */
function narrationDurationMs(audio) {
  const readable = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : null);
  if (audio.readyState >= 1) return Promise.resolve(readable());
  return new Promise((resolve) => {
    const done = () => resolve(readable());
    audio.addEventListener('loadedmetadata', done, { once: true });
    audio.addEventListener('error', done, { once: true });
  });
}

export function hideFlashback(overlay) {
  overlay.classList.remove('is-visible');
  return new Promise((resolve) => {
    setTimeout(() => {
      overlay.classList.add('hidden');
      resolve();
    }, 600);
  });
}

// ---- data prep -----------------------------------------------------------

function prepareMouse(events) {
  if (!events || events.length < 4) return null;
  const points = events;
  const cumulative = [0];
  for (let i = 1; i < points.length; i += 1) {
    cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const pauses = detectPauses(points);
  const start = points[0].timestamp;
  return { points, cumulative, pauses, start, duration: Math.max(1, points[points.length - 1].timestamp - start) };
}

function prepareKeys(events) {
  if (!events || events.length < 2) return null;
  const times = events.map((e) => e.timestamp);
  return { times, start: times[0], duration: Math.max(1, times[times.length - 1] - times[0]) };
}

/** The images the visitor picked in the cisnes station (none if that station was not done). */
function answersFromSources(sources) {
  const source = sources.find((s) => s.selections && s.selections.length);
  if (!source) return [];
  return CISNES_OPTIONS.filter((option) => source.selections.includes(option.id)).map((option) => {
    const image = new Image();
    image.src = option.image;
    return { label: option.label, effect: option.effect, image };
  });
}

function sourceNames(sources, field) {
  const names = sources
    .filter((s) => s[field] && s[field].length)
    .map((s) => (s.experience ? `«${s.experience.title}»` : 'otra experiencia'));
  if (!names.length) return 'la experiencia';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
