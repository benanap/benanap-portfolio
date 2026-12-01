import { describe, it, expect } from 'vitest';
import { validateContent, findEmptyFields, melodyNotes, loadContent } from '../src/content.js';
import site from '../content/site.json';
import about from '../content/about.json';
import projects from '../content/projects.json';
import resume from '../content/resume.json';
import melodies from '../content/melodies.json';
import settings from '../content/settings.json';
import { isValidKey } from '../src/keysig.js';
import { pitchToKey } from '../src/notes.js';

const seed = { site, about, projects, resume, melodies, settings };

describe('seed content', () => {
  it('validates with no warnings', () => {
    const { warnings } = validateContent(seed);
    expect(warnings).toEqual([]);
  });

  it('loads the seed content', () => {
    const c = loadContent();
    expect(c.site.name).toBe('Benjamin Park');
    expect(c.projects.items.map((p) => p.id)).toEqual(['d-jay', 'bu-sy', '6man', 'simple-pvp', 'concert-tickets']);
    expect(c.resume.experience).toHaveLength(3);
    expect(c.resume.leadership).toHaveLength(2);
    expect(c.resume.skills.languages).toEqual(['English', 'Korean', 'German']);
    expect(c.melodies.map((m) => m.reveal)).toEqual(['about', 'projects', 'resume']);
    expect(c.settings.defaultKey).toBe('D major');
  });

  it('has a valid key for every melody and the default key', () => {
    for (const m of melodies) expect(isValidKey(m.key)).toBe(true);
    expect(isValidKey(settings.defaultKey)).toBe(true);
  });

  it('has melodies that can be played in first position in their own key', () => {
    for (const m of melodies) for (const n of m.notes) expect(pitchToKey(n, m.key)).not.toBeNull();
  });

  it('uses only /images/ paths or empty strings for images', () => {
    const paths = [site.avatar, about.photo, ...projects.items.flatMap((p) => [p.photo, ...(p.gallery || [])])];
    for (const p of paths) expect(p === '' || p.startsWith('/images/')).toBe(true);
  });
});

describe('validation', () => {
  it('skips projects without id or title, and duplicate ids', () => {
    const { content, warnings } = validateContent({
      projects: {
        items: [
          { id: 'a', title: 'A' },
          { title: 'No id' },
          { id: 'b' },
          { id: 'a', title: 'Again' },
          'nonsense',
        ],
      },
    });
    expect(content.projects.items.map((p) => p.id)).toEqual(['a']);
    expect(warnings.filter((w) => w.startsWith('projects.json'))).toHaveLength(4);
  });

  it('skips melodies without id and disables bad notes', () => {
    const { content, warnings } = validateContent({
      melodies: [
        { title: 'No id', notes: ['G4'] },
        { id: 'bad', notes: ['G4', 'X9'], reveal: 'projects' },
        { id: 'ok', notes: ['G4'], reveal: 'nowhere', key: 'Z major' },
      ],
    });
    expect(content.melodies.map((m) => m.id)).toEqual(['bad', 'ok']);
    expect(content.melodies[0].notes).toEqual([]);
    expect(content.melodies[1].reveal).toBe('');
    expect(content.melodies[1].key).toBeNull();
    expect(warnings.filter((w) => w.startsWith('melodies.json'))).toHaveLength(4);
  });

  it('falls back when site.name is missing and never throws on garbage', () => {
    const { content, warnings } = validateContent({
      site: { handle: 'someone' }, about: 5, projects: null, resume: 'x', melodies: {}, settings: [],
    });
    expect(content.site.name).toBe('someone');
    expect(content.projects.items).toEqual([]);
    expect(content.about.heading).toBe('About me');
    expect(content.settings).toEqual({ defaultKey: 'C major', revealIntensity: 'normal', startWithReducedMotion: false });
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('hides image paths that do not start with /images/', () => {
    const { content, warnings } = validateContent({
      projects: { items: [{ id: 'a', title: 'A', photo: 'C:/Users/me/pic.png', gallery: ['/images/projects/a.png', 'b.png'] }] },
    });
    expect(content.projects.items[0].photo).toBe('');
    expect(content.projects.items[0].gallery).toEqual(['/images/projects/a.png']);
    expect(warnings.filter((w) => w.includes('/images/'))).toHaveLength(2);
  });

  it('drops empty strings and empty resume entries', () => {
    const { content } = validateContent({
      about: { highlights: ['', '  ', 'One'] },
      resume: { experience: [{ title: '', org: '', bullets: [] }, { title: 'Job' }] },
    });
    expect(content.about.highlights).toEqual(['One']);
    expect(content.resume.experience).toHaveLength(1);
  });

  it('puts featured projects first', () => {
    const { content } = validateContent({
      projects: { items: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B', featured: true }] },
    });
    expect(content.projects.items.map((p) => p.id)).toEqual(['b', 'a']);
  });
});

describe('development notes', () => {
  it('lists empty fields with the file that controls them', () => {
    const { content } = validateContent(seed);
    const notes = findEmptyFields(content);
    expect(notes.about).toContain('about.json: photo is empty.');
    expect(notes.about).toContain('about.json: text is empty.');
    expect(notes.projects).toContain('projects.json: items[0].photo is empty.');
    expect(notes.projects).toContain('projects.json: items[2].gallery is empty.');
    expect(notes.menu).toContain('site.json: avatar is empty.');
    expect(notes.resume).toEqual([]);
  });

  it('flags empty and unverified melodies', () => {
    const { content } = validateContent(seed);
    expect(melodyNotes(content.melodies)).toEqual([
      'melodies.json: [0] "bruch" notes is empty.',
      'melodies.json: [1] "pas-de-deux" is not verified.',
      'melodies.json: [2] "czardas" notes is empty.',
    ]);
  });
});
