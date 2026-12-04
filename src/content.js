// Loads and validates the JSON in /content. Validation never throws:
// problems become console warnings, and invalid items are skipped.

import rawSite from '../content/site.json';
import rawAbout from '../content/about.json';
import rawProjects from '../content/projects.json';
import rawResume from '../content/resume.json';
import rawSettings from '../content/settings.json';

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

/** Links must be web addresses or site paths (for files in public/). */
const isUrl = (u) => /^(https?:\/\/|mailto:|\/)/.test(u);
function url(v, where, warn) {
  const s = str(v);
  if (s && !isUrl(s)) { warn(`${where} should start with https://, mailto: or / (got "${s}"). It is hidden.`); return ''; }
  return s;
}

function cleanSite(raw, warn) {
  const s = isObj(raw) ? raw : {};
  const site = {
    name: str(s.name),
    handle: str(s.handle),
    tagline: str(s.tagline),
    status: str(s.status),
    email: str(s.email),
    github: url(s.github, 'site.json: github', warn),
    linkedin: url(s.linkedin, 'site.json: linkedin', warn),
    instagram: url(s.instagram, 'site.json: instagram', warn),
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
    degree: str(a.degree),
    photo: image(a.photo, 'about.json: photo', warn),
    text: str(a.text),
    highlights: strList(a.highlights),
    // Optional: a link for a highlight, e.g. { "Photographer": "https://..." }.
    highlightLinks: Object.fromEntries(Object.entries(isObj(a.highlightLinks) ? a.highlightLinks : {})
      .map(([k, v]) => [str(k), url(v, `about.json: highlightLinks.${k}`, warn)]).filter(([k, v]) => k && v)),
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
      link: url(p.link, `${where}.link`, warn),
      video: url(p.video, `${where}.video`, warn),
      // Extra buttons on the project page: [{ "label", "url", "download"? }].
      links: (Array.isArray(p.links) ? p.links : []).filter(isObj)
        .map((l, j) => ({ label: str(l.label), url: url(l.url, `${where}.links[${j}].url`, warn), download: l.download === true }))
        .filter((l) => l.label && l.url),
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

function cleanResume(raw, warn) {
  const r = isObj(raw) ? raw : {};
  const skillsRaw = isObj(r.skills) ? r.skills : {};
  const skills = {};
  for (const g of SKILL_GROUPS) skills[g] = strList(skillsRaw[g]);
  return {
    pdf: str(r.pdf),
    // A picture of the resume page, shown floating on the river.
    image: image(r.image, 'resume.json: image', warn),
    education: cleanEntries(r.education, 'education'),
    experience: cleanEntries(r.experience, 'experience'),
    leadership: cleanEntries(r.leadership, 'experience'),
    skills,
  };
}

function cleanSettings(raw) {
  const s = isObj(raw) ? raw : {};
  return { startWithReducedMotion: s.startWithReducedMotion === true };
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
    resume: cleanResume(raw.resume, warn),
    settings: cleanSettings(raw.settings),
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

let cached = null;

/** Validate the bundled JSON once and log any warnings. */
export function loadContent() {
  if (cached) return cached;
  const { content, warnings } = validateContent({
    site: rawSite,
    about: rawAbout,
    projects: rawProjects,
    resume: rawResume,
    settings: rawSettings,
  });
  for (const w of warnings) console.warn(`[content] ${w}`);
  cached = content;
  return content;
}
