import { Compass, Camera, Headphones, MoonStar } from 'lucide-react';
import type { Companion } from '../types';

export const companions = {
  ren: {
    id: 'ren',
    name: 'Ren',
    role: 'Explorer',
    icon: Compass,
    quote: 'Every great adventure starts with a single coin.',
  },
  mei: {
    id: 'mei',
    name: 'Mei',
    role: 'Photographer',
    icon: Camera,
    quote: 'Let’s make room for the things you love.',
  },
  sora: {
    id: 'sora',
    name: 'Sora',
    role: 'Dreamer',
    icon: Headphones,
    quote: 'Small habits turn into something extraordinary.',
  },
  yuki: {
    id: 'yuki',
    name: 'Yuki',
    role: 'Navigator',
    icon: MoonStar,
    quote: 'Pick a destination. We’ll chart a course together.',
  },
} as const satisfies Record<
  Companion,
  { id: Companion; name: string; role: string; icon: typeof Compass; quote: string }
>;
