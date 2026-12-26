export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

const AVATAR_COLORS = [
  '#a8552a', // copper
  '#8f3f4a', // garnet
  '#86641f', // old gold
  '#3f7355', // jade
  '#6d5a8c', // amethyst
  '#8a4a6d', // plum
  '#3f6b74', // deep teal
  '#7a5a43', // cocoa
  '#a5483a', // brick
  '#66702f', // olive
];

export function getAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length]!;
}
