import './styles.css';
import { loadContent } from './content.js';
import { h, img, RENDERERS } from './panels.js';
import { STOPS, chapterAt } from './journey.js';
import { scrollProgress } from './scroll-progress.js';

const content = loadContent();
const { site, about, projects } = content;
const app = document.querySelector('#app');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches || content.settings.startWithReducedMotion;
let city, cityPromise, cityFailed = false;
let menuMode = location.pathname.replace(/\/$/, '') === '/menu';
const dialog = h('dialog', { id: 'portfolio-dialog', class: 'detail-dialog', 'aria-label': 'Portfolio details' });
const dialogBody = h('div', { class: 'reveal-body' });
const close = h('button', { type: 'button', class: 'dialog-close', onclick: () => dialog.close() }, 'Close', h('span', { 'aria-hidden': 'true' }, '×'));
dialog.append(close, dialogBody);
document.body.append(dialog);
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => city?.setPaused(menuMode));
// The only pop-up left: a single project's page (from a project card or Index row).
function openPanel(name, projectIndex) {
  const render = RENDERERS[name];
  if (!render) return;
  const { el } = render(content);
  dialogBody.replaceChildren(el);
  dialog.removeAttribute('aria-labelledby');
  dialog.setAttribute('aria-label', 'Project details');
  dialog.showModal();
  city?.setPaused(true);
  if (projectIndex !== undefined) el.querySelectorAll('.project-card')[projectIndex]?.click();
  (el.querySelector('h2') || close).focus();
  dialogBody.scrollTop = 0;
}
const stage = h('div', { id: 'city-stage', 'aria-hidden': 'true' });
const progressBar = h('div', { class: 'progress-fill' });
const distance = h('span', { class: 'journey-position' }, '00 / 04');
const modeButton = h('button', { class: 'mode-button', type: 'button' });
const navLinks = STOPS.map((stop) => h('a', { href: `#${stop.id}`, 'data-stop': stop.id }, stop.label));
const header = h('header', { class: 'site-header' },
  h('nav', { class: 'top-nav', 'aria-label': 'Portfolio' }, navLinks), modeButton);
function eyebrow(text) { return h('p', { class: 'eyebrow' }, h('span', { class: 'tiny-cross', 'aria-hidden': 'true' }, '+'), text); }
function chapter(id, ...children) { return h('section', { id, class: `chapter chapter-${id}`, 'aria-labelledby': `${id}-title` }, h('div', { class: 'chapter-content' }, ...children)); }
function heading(id, ...text) { return h('h2', { id: `${id}-title`, tabindex: '-1' }, ...text); }
function extLink(url, label) { return url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label, h('span', { class: 'visually-hidden' }, ' (opens in a new tab)')) : null; }
const nameParts = site.name.split(' ');
const hero = chapter('home',
  eyebrow('A portfolio, by way of Boston'),
  h('h1', { id: 'home-title', tabindex: '-1' }, h('span', {}, nameParts.slice(0, -1).join(' ') || site.name), h('span', { class: 'last-name' }, nameParts.length > 1 ? nameParts.at(-1) : '')),
  site.tagline ? h('p', { class: 'hero-description' }, site.tagline) : null,
  site.status ? h('p', { class: 'hero-status' }, h('span', { class: 'status-dot', 'aria-hidden': 'true' }), site.status) : null,
  h('a', { class: 'explore-link', href: '#about' }, h('span', { class: 'scroll-icon', 'aria-hidden': 'true' }), 'Scroll to explore'));
const aboutChapter = chapter('about', eyebrow('Along the Charles · About me'), heading('about', 'A little', h('br'), h('em', {}, 'perspective.')),
  h('div', { class: 'chapter-card about-card' }, img(about.photo, `Photo of ${site.name}`, 'about-photo'),
    about.degree ? h('p', { class: 'section-intro' }, about.degree, h('span', { class: 'about-school' }, ' · Boston University')) : null,
    about.highlights.length ? h('ul', { class: 'about-highlights' }, about.highlights.map((x) => h('li', {}, about.highlightLinks[x] ? extLink(about.highlightLinks[x], x) : x))) : null,
    about.text ? h('p', { class: 'about-line' }, about.text) : null));
const projectRows = projects.items.map((p, i) => h('li', {}, h('button', { class: 'project-row', type: 'button', onclick: () => openPanel('projects', i) },
  h('span', { class: 'project-row-number', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
  h('span', { class: 'project-row-info' }, h('strong', {}, p.title), p.summary ? h('span', { class: 'project-row-description' }, p.summary) : null),
  h('span', { class: 'project-row-type' }, p.tools.slice(0, 2).join(' / ') || p.role), h('span', { class: 'project-open', 'aria-hidden': 'true' }, '+'))));
const projectsChapter = chapter('projects', eyebrow('Back Bay · Selected work'), heading('projects', 'Ideas into', h('br'), h('em', {}, 'something real.')),
  h('div', { class: 'work-list' }, projects.items.length ? h('ul', {}, projectRows) : h('p', {}, 'Coming soon.')));
const resumeChapter = chapter('resume', eyebrow('Boston University · The path so far'), heading('resume', 'Always', h('br'), h('em', {}, 'in progress.')),
  h('div', { class: 'chapter-card resume-inline' }, fullResume()));
// The whole resume, on the page (no pop-up). The chapter already has a heading.
function fullResume() {
  const { el } = RENDERERS.resume(content);
  el.querySelector('.resume-head h2')?.remove();
  return el;
}
const contactChapter = chapter('contact', eyebrow('Boston, Massachusetts · Get in touch'), heading('contact', 'See you', h('br'), h('em', {}, 'around.')),
  h('div', { class: 'chapter-card contact-card' }, site.email ? h('a', { class: 'email-link', href: `mailto:${site.email}` }, 'Say hello', h('span', {}, site.email)) : null,
    h('div', { class: 'social-links' }, extLink(site.github, 'GitHub'), extLink(site.linkedin, 'LinkedIn')), h('a', { class: 'back-top', href: '#home' }, 'Back to the skyline')));
const main = h('main', { id: 'journey' }, hero, aboutChapter, projectsChapter, resumeChapter, contactChapter);
const railLinks = STOPS.map((s) => h('a', { href: `#${s.id}`, 'data-stop': s.id, 'aria-label': s.label }, h('span', { class: 'rail-dot' }), h('span', { class: 'rail-label' }, s.label)));
const rail = h('nav', { class: 'journey-rail', 'aria-label': 'Journey stops' }, h('div', { class: 'rail-line' }, progressBar), ...railLinks);
const footer = h('footer', { class: 'journey-footer' }, h('div', { class: 'footer-right' }, distance));
// While the 3D files download: an empty view with a big blinking cursor where
// the name will be typed. The 3D cursor then takes over and types it.
const loading = h('div', { class: 'city-loading', role: 'status' }, h('span', { class: 'visually-hidden' }, 'Loading the portfolio'), h('span', { class: 'type-cursor', 'aria-hidden': 'true' }));
// The opening plays on a fresh visit to the top of the flythrough only.
let introPending = !reduced && !menuMode && scrollY === 0 && !location.hash;
document.documentElement.classList.toggle('intro', introPending);
function endIntro() { introPending = false; document.documentElement.classList.remove('intro'); }
// Any input during the opening skips ahead (or cancels it if 3D is still loading).
function skipIntro() {
  if (!introPending) return;
  if (city?.introPlaying) city.skipIntro();
  else if (!city) endIntro();
}
addEventListener('wheel', skipIntro, { passive: true });
addEventListener('touchstart', skipIntro, { passive: true });
addEventListener('pointerdown', skipIntro);
addEventListener('keydown', skipIntro);
const flightHeading = h('h1', { class: 'flight-title', tabindex: '-1' }, site.name);
const flightEyebrow = h('p', { class: 'flight-eyebrow', 'aria-live': 'polite', 'aria-atomic': 'true' }, 'A portfolio through Boston');
const flightDescription = h('p', { class: 'flight-description' }, 'Scroll to travel. Select a panel to explore.');
let activeStop = -1;
// Overhead ("page") view: the camera looks straight down on one section.
// null means the normal angled flight that follows scrolling.
let focused = null;
// Section the camera is still flying to after a tab click (passing other sections is expected).
let arrivingAt = null;
// Screen-reader-only summary of the section in view (nothing shows on screen).
const flightCaption = h('aside', { class: 'flight-caption', 'aria-label': 'Current portfolio section' }, flightEyebrow, flightHeading, flightDescription);
function renderCaption() {
  const index = Math.max(0, activeStop);
  const labels = [site.name, about.heading, 'Selected work', 'The path so far', 'Get in touch'];
  const descriptions = [[site.tagline, site.status].filter(Boolean).join(' '), [about.degree, about.text].filter(Boolean).join('. '), `${projects.items.length} projects · Games, tools & data`, content.resume.education[0]?.school || '', site.email || ''];
  flightHeading.textContent = labels[index];
  flightEyebrow.textContent = STOPS[index].place;
  flightDescription.textContent = focused !== null && index === 2 ? 'Select a project on the page to open it. Press Escape or scroll to return.' : descriptions[index];
}
function setFocus(index) {
  focused = index === null || menuMode ? null : index;
  document.documentElement.toggleAttribute('data-overhead', focused !== null);
  city?.setFocus(focused);
  renderCaption();
}
/** Fly to a section; with overhead, end looking straight down on it like a page. */
function goToSection(index, overhead) {
  const target = document.getElementById(STOPS[index].id);
  if (!target) return;
  history.replaceState({}, '', `${location.pathname}#${STOPS[index].id}`);
  target.scrollIntoView({ behavior: reduced || menuMode ? 'instant' : 'smooth', block: 'start' });
  arrivingAt = overhead && !menuMode ? index : null;
  if (!menuMode) setFocus(overhead ? index : null);
  (menuMode ? target.querySelector('h1, h2') : flightHeading)?.focus({ preventScroll: true });
}
// Scrolling yourself (wheel, touch, keys) drops back into the angled flight.
const leaveOverhead = () => { if (focused !== null && !dialog.open) setFocus(null); };
addEventListener('wheel', leaveOverhead, { passive: true });
addEventListener('touchmove', leaveOverhead, { passive: true });
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End']);
addEventListener('keydown', (e) => {
  if (focused === null || dialog.open) return;
  const onControl = e.target instanceof Element && e.target.closest('button, a, input, textarea, select');
  if (e.key === 'Escape' || (SCROLL_KEYS.has(e.key) && !onControl)) leaveOverhead();
});
app.replaceChildren(stage, h('div', { class: 'scene-shade', 'aria-hidden': 'true' }), h('a', { class: 'skip-link', href: '/menu' }, 'Read portfolio without 3D'), header, main, flightCaption, rail, footer, loading);
function applyMotion(value) {
  reduced = value;
  document.documentElement.classList.toggle('reduced-motion', reduced);
  city?.setReducedMotion(reduced);
}
function applyMode() {
  document.documentElement.classList.toggle('list-mode', menuMode);
  modeButton.textContent = cityFailed ? 'Index view' : menuMode ? 'Explore Boston' : 'Index';
  modeButton.disabled = cityFailed;
  modeButton.setAttribute('aria-label', menuMode ? 'Open Boston flythrough' : 'View portfolio without the flythrough');
  for (const section of main.children) {
    section.inert = !menuMode;
    if (menuMode) section.removeAttribute('aria-hidden');
    else section.setAttribute('aria-hidden', 'true');
  }
  flightCaption.hidden = menuMode;
  if (menuMode && focused !== null) setFocus(null);
  if (menuMode) endIntro();
  city?.setPaused(menuMode || dialog.open);
  if (menuMode) loading.hidden = true;
}
modeButton.addEventListener('click', () => { menuMode = !menuMode; history.pushState({}, '', menuMode ? '/menu' : '/'); applyMode(); window.scrollTo({ top: 0, behavior: 'instant' }); if (!menuMode) initCity(); });
addEventListener('popstate', () => { menuMode = location.pathname.replace(/\/$/, '') === '/menu'; applyMode(); if (!menuMode) initCity(); });
motionQuery.addEventListener('change', (e) => applyMotion(e.matches || content.settings.startWithReducedMotion));
applyMotion(reduced); applyMode();
let scrollFrame = 0;
function updateJourney() {
  scrollFrame = 0;
  // Document positions stay correct even if something is later added above <main>.
  const offsets = [...main.children].map((section) => section.getBoundingClientRect().top + scrollY);
  // Phones can end the page slightly before the last chapter's top (svh vs. a
  // hidden address bar), so the bottom of the page always counts as the last stop.
  const atBottom = scrollY > 0 && scrollY >= document.documentElement.scrollHeight - innerHeight - 2;
  const progress = atBottom ? 1 : scrollProgress(scrollY, offsets);
  const index = chapterAt(progress);
  if (index === arrivingAt) arrivingAt = null;
  // Any other way of reaching a different section (scrollbar drag, jump) leaves the page view.
  if (focused !== null && index !== focused && arrivingAt === null) setFocus(null);
  if (activeStop !== index) {
    activeStop = index;
    renderCaption();
  }
  city?.setProgress(progress);
  progressBar.style.transform = `scaleY(${progress})`;
  distance.textContent = `${String(index).padStart(2, '0')} / 04`;
  [...navLinks, ...railLinks].forEach((a) => { if (a.dataset.stop === STOPS[index].id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
}
addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateJourney); }, { passive: true });
addEventListener('resize', updateJourney);
// Images and user font settings can change section heights after initial layout.
const layoutObserver = new ResizeObserver(() => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateJourney);
});
[...main.children].forEach((section) => layoutObserver.observe(section));
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const index = STOPS.findIndex((s) => s.id === a.hash.slice(1));
  if (index < 0) return;
  e.preventDefault();
  // The section tabs on the left fly in and look straight down at that section.
  goToSection(index, Boolean(a.closest('.journey-rail')));
}));
async function initCity() {
  if (cityPromise) return cityPromise;
  cityPromise = (async () => {
    loading.hidden = false;
    try {
      const { createBoston } = await import('./boston.js');
      city = createBoston(stage, {
        reducedMotion: reduced,
        content,
        onProject: (i) => openPanel('projects', i),
        onSection: (i) => goToSection(i, true),
        intro: introPending,
        onIntroDone: endIntro,
      });
      city.setFocus(focused);
      city.setPaused(menuMode || dialog.open);
      updateJourney();
      loading.hidden = true;
    } catch (err) {
      console.warn('The journey could not load. All portfolio content remains available.', err);
      loading.hidden = true;
      document.documentElement.classList.add('no-webgl');
      cityFailed = true;
      endIntro();
      menuMode = true;
      applyMode();
    }
  })();
  return cityPromise;
}
updateJourney(); if (!menuMode) initCity();
