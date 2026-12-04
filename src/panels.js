// Renders the About, Projects and Resume panels from validated JSON.
// Content is always inserted as text, never as HTML.

import { findEmptyFields } from './content.js';

let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

/** Tiny DOM helper: h('p', { class: 'x' }, 'text', child, ...) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false || c === '') continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

/** An image that removes itself if the file is missing, so nothing looks broken. */
export function img(src, alt, cls) {
  if (!src) return null;
  const el = h('img', { src, alt: alt || '', loading: 'lazy', decoding: 'async', class: cls });
  el.addEventListener('error', () => {
    const fig = el.closest('[data-image-wrap]');
    (fig || el).remove();
    if (import.meta.env.DEV) console.warn(`[content] Image not found: ${src}. Check the file is in public${src}.`);
  });
  return el;
}

function comingSoon() {
  return h('div', { class: 'card coming-soon' }, h('p', {}, 'Coming soon.'));
}

function devBox(lines) {
  if (!import.meta.env.DEV || !lines.length) return null;
  return h('aside', { class: 'dev-notes', 'aria-label': 'Development notes' },
    h('p', { class: 'dev-notes-title' }, `Dev only: ${lines.length} empty field${lines.length > 1 ? 's' : ''}`),
    h('ul', {}, lines.map((l) => h('li', {}, l))),
  );
}

function linkButton(href, label, cls = 'btn', download = false) {
  if (!href) return null;
  const external = /^https?:\/\//.test(href);
  // Site files such as a PDF preview also open in a new tab, unless downloaded.
  const newTab = !download && (external || /\.pdf$/i.test(href));
  return h('a', {
    class: cls, href, download: download ? '' : null,
    target: newTab ? '_blank' : null, rel: newTab ? 'noopener noreferrer' : null,
  }, label, newTab ? h('span', { class: 'visually-hidden' }, ' (opens in a new tab)') : null);
}

// About ----------------------------------------------------------------

export function renderAbout(content) {
  const a = content.about;
  const headingId = nextId('about');
  const photo = img(a.photo, a.heading, 'about-photo');
  const hasAny = a.photo || a.text || a.highlights.length;
  const root = h('section', { class: 'panel panel-about' },
    h('header', { class: `about-head${photo ? ' with-photo' : ''}` },
      photo ? h('div', { 'data-image-wrap': true, class: 'about-photo-wrap' }, photo) : null,
      h('h2', { id: headingId, tabindex: '-1' }, a.heading),
    ),
    a.text ? a.text.split(/\n{2,}/).map((p) => h('p', { class: 'about-text' }, p)) : null,
    a.highlights.length ? h('ul', { class: 'highlights' }, a.highlights.map((x) => h('li', {}, x))) : null,
    hasAny ? null : comingSoon(),
    devBox(import.meta.env.DEV ? findEmptyFields(content).about : []),
  );
  return { el: root, labelId: headingId };
}

// Projects -------------------------------------------------------------

function tags(list) {
  if (!list.length) return null;
  return h('ul', { class: 'tags', 'aria-label': 'Tools' }, list.map((t) => h('li', {}, t)));
}

function gallery(images, title) {
  if (!images.length) return null;
  let index = 0;
  const live = h('p', { class: 'gallery-count', 'aria-live': 'polite' });
  const frame = h('div', { class: 'gallery-frame' });
  const prev = h('button', { type: 'button', class: 'gallery-btn', 'aria-label': 'Previous image' }, '‹');
  const next = h('button', { type: 'button', class: 'gallery-btn', 'aria-label': 'Next image' }, '›');
  const root = h('div', {
    class: 'gallery', role: 'region', 'aria-roledescription': 'gallery', 'aria-label': `${title} gallery`, tabindex: '0',
  }, frame, images.length > 1 ? h('div', { class: 'gallery-controls' }, prev, live, next) : null);

  function show(i) {
    index = (i + images.length) % images.length;
    const src = images[index];
    const el = img(src, `${title}, image ${index + 1} of ${images.length}`, 'gallery-img');
    el.addEventListener('error', () => {
      // Missing file: drop that file (not whatever is showing now) from the gallery.
      const wasShowing = images[index] === src;
      images = images.filter((s) => s !== src);
      if (!images.length) { root.remove(); return; }
      if (images.length === 1) root.querySelector('.gallery-controls')?.remove();
      if (wasShowing) show(index);
      else { index = Math.max(0, images.indexOf(frame.querySelector('img')?.getAttribute('src'))); live.textContent = `${index + 1} / ${images.length}`; }
    }, { once: true });
    frame.replaceChildren(el);
    live.textContent = `${index + 1} / ${images.length}`;
  }
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
  });
  show(0);
  return root;
}

function linkLabel(url) {
  if (/github\.com/i.test(url)) return 'View code on GitHub';
  if (/itch\.io/i.test(url)) return 'Play on itch.io';
  if (/roblox\.com/i.test(url)) return 'Play on Roblox';
  return 'Visit project';
}

function projectDetail(p, back) {
  const headingId = nextId('project');
  const meta = [
    p.role ? h('div', {}, h('dt', {}, 'Role'), h('dd', {}, p.role)) : null,
    p.date ? h('div', {}, h('dt', {}, 'Date'), h('dd', {}, p.date)) : null,
    p.tools.length ? h('div', {}, h('dt', {}, 'Tools'), h('dd', {}, tags(p.tools))) : null,
  ].filter(Boolean);
  const actions = [
    linkButton(p.link, linkLabel(p.link)),
    linkButton(p.video, 'Watch video', 'btn btn-ghost'),
    ...p.links.map((l) => linkButton(l.url, l.label, 'btn btn-ghost', l.download)),
  ].filter(Boolean);
  const images = p.gallery.length ? p.gallery : p.photo ? [p.photo] : [];
  return h('article', { class: 'project-detail', 'aria-labelledby': headingId },
    h('button', { type: 'button', class: 'btn-back', onclick: back }, '← All projects'),
    h('h2', { id: headingId, tabindex: '-1' }, p.title),
    p.summary ? h('p', { class: 'lede' }, p.summary) : null,
    gallery([...images], p.title),
    p.details ? h('p', {}, p.details) : null,
    meta.length ? h('dl', { class: 'meta' }, meta) : null,
    actions.length ? h('div', { class: 'actions' }, actions) : null,
  );
}

function projectCard(p, open) {
  const thumb = img(p.photo, p.title, 'card-thumb');
  return h('li', {},
    h('button', { type: 'button', class: `card project-card${p.featured ? ' featured' : ''}`, onclick: () => open(p) },
      thumb ? h('span', { class: 'card-thumb-wrap', 'data-image-wrap': true }, thumb) : null,
      h('span', { class: 'card-body' },
        p.featured ? h('span', { class: 'badge' }, 'Featured') : null,
        h('span', { class: 'card-title' }, p.title),
        p.date ? h('span', { class: 'card-date' }, p.date) : null,
        p.summary ? h('span', { class: 'card-summary' }, p.summary) : null,
        p.tools.length ? h('span', { class: 'tags', 'aria-hidden': 'true' }, p.tools.map((t) => h('span', { class: 'tag' }, t))) : null,
        p.tools.length ? h('span', { class: 'visually-hidden' }, `Tools: ${p.tools.join(', ')}`) : null,
      ),
    ),
  );
}

export function renderProjects(content) {
  const items = content.projects.items;
  const headingId = nextId('projects');
  const view = h('div', { class: 'projects-view' });
  const dev = devBox(import.meta.env.DEV ? findEmptyFields(content).projects : []);
  const root = h('section', { class: 'panel panel-projects' }, view, dev);
  let lastCard = null;

  function showGrid(focusId) {
    const grid = items.length
      ? h('ul', { class: 'card-grid' }, items.map((p) => projectCard(p, (proj) => {
        lastCard = proj.id;
        showDetail(proj);
      })))
      : comingSoon();
    view.replaceChildren(h('h2', { id: headingId, tabindex: '-1' }, 'Projects'), grid);
    if (focusId) {
      const idx = items.findIndex((p) => p.id === focusId);
      grid.querySelectorAll?.('.project-card')[idx]?.focus();
    }
  }
  function showDetail(p) {
    view.replaceChildren(projectDetail(p, () => showGrid(lastCard)));
    view.querySelector('h2')?.focus();
    root.closest('.reveal-body')?.scrollTo?.(0, 0);
  }
  showGrid();
  return { el: root, labelId: headingId };
}

// Resume ---------------------------------------------------------------

function entryList(list, kind) {
  return h('ul', { class: 'entries' }, list.map((e) => {
    const title = kind === 'education' ? e.school : e.title;
    const sub = kind === 'education' ? e.degree : e.org;
    const points = kind === 'education' ? e.details : e.bullets;
    return h('li', { class: 'entry' },
      h('div', { class: 'entry-head' },
        title ? h('h4', {}, title) : null,
        e.dates ? h('span', { class: 'entry-dates' }, e.dates) : null,
      ),
      sub ? h('p', { class: 'entry-sub' }, sub) : null,
      points.length ? h('ul', { class: 'bullets' }, points.map((b) => h('li', {}, b))) : null,
    );
  }));
}

const SKILL_LABELS = { technical: 'Technical', creative: 'Creative', languages: 'Languages', interests: 'Interests' };

/**
 * Resolve whether the resume PDF really exists. Missing files are hidden so
 * the button never leads to a 404 page.
 */
const pdfChecks = new Map();
export function checkPdf(url) {
  if (!url) return Promise.resolve(false);
  if (!pdfChecks.has(url)) {
    pdfChecks.set(url, fetch(url, { method: 'HEAD' })
      .then((r) => r.ok && /pdf|octet-stream/i.test(r.headers.get('content-type') || ''))
      .catch(() => false));
  }
  return pdfChecks.get(url);
}

export function pdfButton(url, label = 'Download resume (PDF)') {
  if (!url) return null;
  const a = h('a', { class: 'btn', href: url, download: '', hidden: true }, label);
  checkPdf(url).then((ok) => {
    if (ok) a.hidden = false;
    else {
      a.remove();
      if (import.meta.env.DEV) console.warn(`[content] ${url} was not found. Add the file to public${url}.`);
    }
  });
  return a;
}

export function renderResume(content) {
  const r = content.resume;
  const headingId = nextId('resume');
  const skills = Object.entries(r.skills).filter(([, list]) => list.length);
  const sections = [
    r.education.length ? h('section', { class: 'resume-section' }, h('h3', {}, 'Education'), entryList(r.education, 'education')) : null,
    r.experience.length ? h('section', { class: 'resume-section' }, h('h3', {}, 'Experience'), entryList(r.experience)) : null,
    r.leadership.length ? h('section', { class: 'resume-section' }, h('h3', {}, 'Leadership'), entryList(r.leadership)) : null,
    skills.length ? h('section', { class: 'resume-section' }, h('h3', {}, 'Skills'),
      h('dl', { class: 'skills' }, skills.map(([k, list]) => h('div', {},
        h('dt', {}, SKILL_LABELS[k] || k),
        h('dd', {}, tags(list)),
      )))) : null,
  ].filter(Boolean);

  const dev = import.meta.env.DEV ? findEmptyFields(content).resume : [];
  const missingPdf = h('span');
  const root = h('section', { class: 'panel panel-resume' },
    h('div', { class: 'resume-head' },
      h('h2', { id: headingId, tabindex: '-1' }, 'Resume'),
      pdfButton(r.pdf),
    ),
    sections.length ? sections : comingSoon(),
    devBox(dev),
    missingPdf,
  );
  if (import.meta.env.DEV && r.pdf) {
    checkPdf(r.pdf).then((ok) => {
      if (ok) return;
      const box = root.querySelector('.dev-notes ul');
      const line = h('li', {}, `resume.json: pdf points to ${r.pdf}, but public${r.pdf} does not exist yet.`);
      if (box) box.append(line);
      else missingPdf.replaceWith(devBox([line.textContent]));
    });
  }
  return { el: root, labelId: headingId };
}

export const RENDERERS = { about: renderAbout, projects: renderProjects, resume: renderResume };
