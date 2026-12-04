import { describe, it, expect } from 'vitest';
import { validateContent, findEmptyFields, loadContent } from '../src/content.js';
import site from '../content/site.json';
import about from '../content/about.json';
import projects from '../content/projects.json';
import resume from '../content/resume.json';
import settings from '../content/settings.json';

const seed = { site, about, projects, resume, settings };

describe('seed content', () => {
  it('validates with no warnings', () => {
    const { warnings } = validateContent(seed);
    expect(warnings).toEqual([]);
  });

  it('loads the seed content', () => {
    const c = loadContent();
    expect(c.site.name).toBe('Benjamin Park');
    expect(c.projects.items.map((p) => p.id)).toEqual(['d-jay', 'bu-sy', '6man', 'nike-pit-exit', 'simple-pvp', 'concert-tickets']);
    expect(c.resume.experience).toHaveLength(2);
    expect(c.resume.leadership).toHaveLength(3);
    expect(c.resume.skills.languages).toEqual(['English', 'Korean (conversational)', 'German (AP German Language and Culture: 4/5)']);
    expect(c.about.degree).toBe('Data Science and Business');
    expect(c.about.highlightLinks.Photographer.startsWith('https://www.instagram.com/')).toBe(true);
    expect(c.site.status).toBe('Looking for opportunities');
    expect(c.projects.items.find((p) => p.id === 'nike-pit-exit').links.map((l) => l.download)).toEqual([false, true]);
    expect(c.settings).toEqual({ startWithReducedMotion: false });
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

  it('falls back when site.name is missing and never throws on garbage', () => {
    const { content, warnings } = validateContent({
      site: { handle: 'someone' }, about: 5, projects: null, resume: 'x', settings: [],
    });
    expect(content.site.name).toBe('someone');
    expect(content.projects.items).toEqual([]);
    expect(content.about.heading).toBe('About me');
    expect(content.settings).toEqual({ startWithReducedMotion: false });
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

describe('links', () => {
  it('keeps web, mailto and site-path links and drops anything else', () => {
    const { content, warnings } = validateContent({
      projects: { items: [{ id: 'a', title: 'A', link: 'javascript:alert(1)', links: [
        { label: 'Slides', url: '/files/a.pdf', download: true },
        { label: 'Bad', url: 'ftp://x' },
        { label: '', url: 'https://example.com' },
      ] }] },
    });
    const p = content.projects.items[0];
    expect(p.link).toBe('');
    expect(p.links).toEqual([{ label: 'Slides', url: '/files/a.pdf', download: true }]);
    expect(warnings.some((w) => w.includes('items[0].link'))).toBe(true);
  });
});

describe('development notes', () => {
  it('lists empty fields with the file that controls them', () => {
    const { content } = validateContent(seed);
    const notes = findEmptyFields(content);
    expect(notes.about).toEqual([]);
    expect(notes.projects).toContain('projects.json: items[5].photo is empty.');
    expect(notes.projects).toContain('projects.json: items[2].gallery is empty.');
    expect(notes.menu).toContain('site.json: avatar is empty.');
    // The current resume lists technical skills and languages only.
    expect(notes.resume).toEqual(['resume.json: skills.creative is empty.', 'resume.json: skills.interests is empty.']);
  });
});
