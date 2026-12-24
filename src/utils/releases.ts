import { version } from '../../package.json';
import changelog from '../../CHANGELOG.md?raw';

// Bundle the notes with the running app so an offline install always shows its own release.
export const appVersion = 'v' + version;

export const releases = changelog
  .split(/^## /m)
  .slice(1)
  .map((section) => {
    const [heading = '', title = '', ...items] = section.trim().split(/\r?\n/).filter(Boolean);
    const [label = '', date = ''] = heading.split(' - ');
    return { label, date, title, changes: items.map((item) => item.replace(/^- /, '')) };
  });
