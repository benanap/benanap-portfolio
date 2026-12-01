// The plain menu: everything on the site without playing the violin.

import { h, img, pdfButton } from './panels.js';
import { findEmptyFields, melodyNotes } from './content.js';

function contactLinks(site) {
  const links = [];
  if (site.email) links.push(h('li', {}, h('a', { href: `mailto:${site.email}` }, h('span', { class: 'contact-label' }, 'Email'), h('span', { class: 'contact-value' }, site.email))));
  if (site.github) links.push(h('li', {}, h('a', { href: site.github, target: '_blank', rel: 'noopener noreferrer' }, h('span', { class: 'contact-label' }, 'GitHub'), h('span', { class: 'contact-value' }, site.github.replace(/^https?:\/\/(www\.)?/, '')), h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'))));
  if (site.linkedin) links.push(h('li', {}, h('a', { href: site.linkedin, target: '_blank', rel: 'noopener noreferrer' }, h('span', { class: 'contact-label' }, 'LinkedIn'), h('span', { class: 'contact-value' }, site.linkedin.replace(/^https?:\/\/(www\.)?/, '')), h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'))));
  return links;
}

/**
 * @param {object} content validated content
 * @param {object} o
 * @param {(name: string) => void} o.openPanel
 * @param {(e: Event) => void} o.onRoomLink navigate to the violin room
 * @param {string} o.roomHref
 * @param {boolean} o.touchOnly
 * @param {HTMLElement} o.motionToggle
 */
export function renderMenu(content, { openPanel, onRoomLink, roomHref, touchOnly, motionToggle }) {
  const { site, resume } = content;
  const avatar = img(site.avatar, site.name, 'avatar');
  const contact = contactLinks(site);

  const item = (name, label, desc) => h('li', {},
    h('button', { type: 'button', class: 'menu-item', onclick: () => openPanel(name) },
      h('span', { class: 'menu-item-label' }, label),
      h('span', { class: 'menu-item-desc' }, desc),
    ));

  const projectCount = content.projects.items.length;
  const devLines = import.meta.env.DEV ? [...findEmptyFields(content).menu, ...melodyNotes(content.melodies)] : [];

  return h('main', { class: 'menu', id: 'menu-main', 'aria-labelledby': 'menu-title' },
    h('header', { class: 'menu-head' },
      avatar ? h('div', { class: 'avatar-wrap', 'data-image-wrap': true }, avatar) : null,
      h('div', {},
        h('h1', { id: 'menu-title', tabindex: '-1' }, site.name),
        site.handle ? h('p', { class: 'handle' }, `@${site.handle}`) : null,
        site.tagline ? h('p', { class: 'tagline' }, site.tagline) : null,
      ),
    ),
    touchOnly ? h('p', { class: 'touch-note' },
      'The violin needs a keyboard and a mouse, so this device starts on the menu. ',
      h('a', { href: roomHref, onclick: onRoomLink }, 'Open the violin room anyway'), '.') : null,
    h('nav', { 'aria-label': 'Sections' },
      h('ul', { class: 'menu-list' },
        item('about', 'About me', 'Who I am and what I do'),
        item('projects', 'Projects', projectCount ? `${projectCount} project${projectCount > 1 ? 's' : ''}: games, tools, and data` : 'Coming soon'),
        item('resume', 'Resume', 'Education, experience, leadership, and skills'),
      ),
      resume.pdf ? h('p', { class: 'menu-pdf' }, pdfButton(resume.pdf)) : null,
    ),
    contact.length ? h('section', { class: 'contact', 'aria-labelledby': 'contact-title' },
      h('h2', { id: 'contact-title' }, 'Contact'),
      h('ul', { class: 'contact-list' }, contact),
    ) : null,
    h('footer', { class: 'menu-foot' },
      touchOnly ? null : h('a', { class: 'btn', href: roomHref, onclick: onRoomLink }, 'Play the violin'),
      motionToggle,
    ),
    import.meta.env.DEV && devLines.length ? h('aside', { class: 'dev-notes', 'aria-label': 'Development notes' },
      h('p', { class: 'dev-notes-title' }, 'Dev only: content notes'),
      h('ul', {}, devLines.map((l) => h('li', {}, l)))) : null,
  );
}
