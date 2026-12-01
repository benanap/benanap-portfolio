// Loads and validates the JSON in /content. Validation never throws:
// problems become console warnings, and invalid items are skipped.

import rawSite from '../content/site.json';
import rawAbout from '../content/about.json';
import rawProjects from '../content/projects.json';
import rawResume from '../content/resume.json';
import rawMelodies from '../content/melodies.json';
import rawSettings from '../content/settings.json';

import { isPitch } from './notes.js';
import { normalizeKeyName } from './keysig.js';

export const REVEALS = ['about', 'projects', 'resume'];
export const INTENSITIES = ['subtle', 'normal', 'strong'];
export const SKILL_GROUPS = ['technical', 'creative', 'languages', 'interests'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const strList = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

/** Image paths should start with /images/. Anything else is cleared with a warning. */
function image(v, where, warn) {
  const s = str(v);
  if (!s) return '';
  if (!s.startsWith('/images/')) {
    warn(`${where} should start with "/images/" (got "${s}"). The image is hidden.`);
    return '';
  }
  return s;
}

function cleanSite(raw, warn) {
  const s = isObj(raw) ? raw : {};
  const site = {
    name: str(s.name),
    handle: str(s.handle),
    tagline: str(s.tagline),
    email: str(s.email),
    github: str(s.github),
    linkedin: str(s.linkedin),
    avatar: image(s.avatar, 'site.json: avatar', warn),
  };
  if (!site.name) {
    warn('site.json: "name" is required. Using the handle instead.');
    site.name = site.handle || 'Portfolio';
  }
  return site;
}

function cleanAbout(raw, warn) {
  const a = isObj(raw) ? raw : {};
  return {
    heading: str(a.heading) || 'About me',
    photo: image(a.photo, 'about.json: photo', warn),
    text: str(a.text),
    highlights: strList(a.highlights),
  };
}

function cleanProjects(raw, warn) {
  const list = isObj(raw) && Array.isArray(raw.items) ? raw.items : Array.isArray(raw) ? raw : [];
  if (!isObj(raw) || !Array.isArray(raw.items)) {
    warn('projects.json: expected { "items": [ ... ] }.');
  }
  const seen = new Set();
  const items = [];
  list.forEach((p, i) => {
    const where = `projects.json: items[${i}]`;
    if (!isObj(p)) { warn(`${where} is not an object. Skipped.`); return; }
    const id = str(p.id);
    const title = str(p.title);
    if (!id) { warn(`${where} is missing "id". Skipped.`); return; }
    if (!title) { warn(`${where} ("${id}") is missing "title". Skipped.`); return; }
    if (seen.has(id)) { warn(`${where} repeats id "${id}". Skipped.`); return; }
    seen.add(id);
    items.push({
      id,
      title,
      summary: str(p.summary),
      details: str(p.details),
      date: str(p.date),
      role: str(p.role),
      tools: strList(p.tools),
      photo: image(p.photo, `${where}.photo`, warn),
      gallery: (Array.isArray(p.gallery) ? p.gallery : [])
        .map((g, j) => image(g, `${where}.gallery[${j}]`, warn)).filter(Boolean),
      link: str(p.link),
      video: str(p.video),
      featured: p.featured === true,
      sourceIndex: i,
    });
  });
  // Featured projects first; otherwise keep the order in the file.
  items.sort((a, b) => (b.featured - a.featured) || (a.sourceIndex - b.sourceIndex));
  return { items };
}

function cleanEntries(list, kind) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObj).map((e) => (kind === 'education'
    ? { school: str(e.school), degree: str(e.degree), dates: str(e.dates), details: strList(e.details) }
    : { title: str(e.title), org: str(e.org), dates: str(e.dates), bullets: strList(e.bullets) }))
    .filter((e) => Object.values(e).some((v) => (Array.isArray(v) ? v.length : v)));
}

function cleanResume(raw) {
  const r = isObj(raw) ? raw : {};
  const skillsRaw = isObj(r.skills) ? r.skills : {};
  const skills = {};
  for (const g of SKILL_GROUPS) skills[g] = strList(skillsRaw[g]);
  return {
    pdf: str(r.pdf),
    education: cleanEntries(r.education, 'education'),
    experience: cleanEntries(r.experience, 'experience'),
    leadership: cleanEntries(r.leadership, 'experience'),
    skills,
  };
}

function cleanMelodies(raw, warn) {
  const list = Array.isArray(raw) ? raw : [];
  if (!Array.isArray(raw)) warn('melodies.json: expected an array of melodies.');
  const seen = new Set();
  const out = [];
  list.forEach((m, i) => {
    const where = `melodies.json: [${i}]`;
    if (!isObj(m)) { warn(`${where} is not an object. Skipped.`); return; }
    const id = str(m.id);
    if (!id) { warn(`${where} is missing "id". Skipped.`); return; }
    if (seen.has(id)) { warn(`${where} repeats id "${id}". Skipped.`); return; }
    seen.add(id);
    let notes = strList(m.notes);
    const bad = notes.filter((n) => !isPitch(n));
    if (bad.length) {
      warn(`${where} ("${id}") has notes that are not pitch names: ${bad.join(', ')}. The melody is disabled until fixed.`);
      notes = [];
    }
    const key = m.key ? normalizeKeyName(m.key) : null;
    if (m.key && !key) warn(`${where} ("${id}") has an unknown key "${m.key}". Use a name like "G major" or "D minor".`);
    let reveal = str(m.reveal).toLowerCase();
    if (reveal && !REVEALS.includes(reveal)) {
      warn(`${where} ("${id}") has reveal "${m.reveal}". Use about, projects, or resume.`);
      reveal = '';
    }
    out.push({
      id,
      title: str(m.title) || id,
      key,
      reveal,
      notes,
      verified: m.verified === true,
      note: str(m.note),
    });
  });
  return out;
}

function cleanSettings(raw, warn) {
  const s = isObj(raw) ? raw : {};
  let defaultKey = normalizeKeyName(s.defaultKey);
  if (!defaultKey) {
    if (s.defaultKey) warn(`settings.json: unknown defaultKey "${s.defaultKey}". Using C major.`);
    defaultKey = 'C major';
  }
  let revealIntensity = str(s.revealIntensity).toLowerCase() || 'normal';
  if (!INTENSITIES.includes(revealIntensity)) {
    warn(`settings.json: revealIntensity should be subtle, normal, or strong. Using normal.`);
    revealIntensity = 'normal';
  }
  return { defaultKey, revealIntensity, startWithReducedMotion: s.startWithReducedMotion === true };
}

/**
 * Validate raw JSON objects. Returns cleaned content plus a list of warnings.
 * Pure: safe to call from tests.
 */
export function validateContent(raw = {}) {
  const warnings = [];
  const warn = (msg) => warnings.push(msg);
  const content = {
    site: cleanSite(raw.site, warn),
    about: cleanAbout(raw.about, warn),
    projects: cleanProjects(raw.projects, warn),
    resume: cleanResume(raw.resume),
    melodies: cleanMelodies(raw.melodies, warn),
    settings: cleanSettings(raw.settings, warn),
  };
  return { content, warnings };
}

/**
 * List empty optional fields, grouped by panel, for the development notes box.
 * Each entry reads like "projects.json: items[0].photo is empty."
 */
export function findEmptyFields(content) {
  const empty = (v) => (Array.isArray(v) ? v.length === 0 : !v);
  const out = { about: [], projects: [], resume: [], menu: [] };

  for (const f of ['avatar', 'handle', 'tagline', 'email', 'github', 'linkedin']) {
    if (empty(content.site[f])) out.menu.push(`site.json: ${f} is empty.`);
  }
  for (const f of ['photo', 'text', 'highlights']) {
    if (empty(content.about[f])) out.about.push(`about.json: ${f} is empty.`);
  }
  if (!content.projects.items.length) out.projects.push('projects.json: items is empty.');
  for (const p of content.projects.items) {
    for (const f of ['summary', 'details', 'date', 'role', 'tools', 'photo', 'gallery', 'link', 'video']) {
      if (empty(p[f])) out.projects.push(`projects.json: items[${p.sourceIndex}].${f} is empty.`);
    }
  }
  const r = content.resume;
  if (empty(r.pdf)) out.resume.push('resume.json: pdf is empty.');
  for (const f of ['education', 'experience', 'leadership']) {
    if (empty(r[f])) out.resume.push(`resume.json: ${f} is empty.`);
  }
  for (const g of SKILL_GROUPS) {
    if (empty(r.skills[g])) out.resume.push(`resume.json: skills.${g} is empty.`);
  }
  return out;
}

/** Notes about melodies for the development box (empty or unverified). */
export function melodyNotes(melodies) {
  const out = [];
  melodies.forEach((m, i) => {
    if (!m.notes.length) out.push(`melodies.json: [${i}] "${m.id}" notes is empty.`);
    else if (!m.verified) out.push(`melodies.json: [${i}] "${m.id}" is not verified.`);
  });
  return out;
}

let cached = null;

/** Validate the bundled JSON once and log any warnings. */
export function loadContent() {
  if (cached) return cached;
  const { content, warnings } = validateContent({
    site: rawSite,
    about: rawAbout,
    projects: rawProjects,
    resume: rawResume,
    melodies: rawMelodies,
    settings: rawSettings,
  });
  for (const w of warnings) console.warn(`[content] ${w}`);
  cached = content;
  return content;
}
