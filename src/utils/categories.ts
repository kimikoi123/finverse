import {
  Banknote,
  BriefcaseBusiness,
  Bus,
  Car,
  Clapperboard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Package,
  ReceiptText,
  ShoppingBag,
  Tag,
  Ticket,
  Undo2,
  Utensils,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface CategoryDef {
  value: string;
  label: string;
}

const DEFAULT_ICONS: Record<string, LucideIcon> = {
  food: Utensils,
  transport: Car,
  accommodation: Home,
  activities: Ticket,
  shopping: ShoppingBag,
  general: ReceiptText,
};

const DEFAULT_COLORS: Record<string, string> = {
  food: 'text-primary bg-primary/15',
  transport: 'text-accent bg-accent/15',
  accommodation: 'text-plum bg-plum/15',
  activities: 'text-success bg-success/15',
  shopping: 'text-rose bg-rose/15',
  general: 'text-text-secondary bg-text-secondary/15',
};

const DEFAULT_BAR_COLORS: Record<string, string> = {
  food: 'bg-primary',
  transport: 'bg-accent',
  accommodation: 'bg-plum',
  activities: 'bg-success',
  shopping: 'bg-rose',
  general: 'bg-text-secondary',
};

const DEFAULT_CATEGORIES: CategoryDef[] = [
  { value: 'food', label: 'Food & Drinks' },
  { value: 'transport', label: 'Transport' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'activities', label: 'Activities' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'general', label: 'General' },
];

const CUSTOM_COLOR = 'text-accent-warm bg-accent-warm/15';
const CUSTOM_BAR_COLOR = 'bg-accent-warm';

export function getAllCategories(customCategories?: string[]): CategoryDef[] {
  const custom = (customCategories ?? []).map((name) => ({
    value: name,
    label: name.charAt(0).toUpperCase() + name.slice(1),
  }));
  return [...DEFAULT_CATEGORIES, ...custom];
}

export function getCategoryIcon(key: string): LucideIcon {
  return DEFAULT_ICONS[key] ?? Tag;
}

export function getCategoryColor(key: string): string {
  return DEFAULT_COLORS[key] ?? CUSTOM_COLOR;
}

export function getCategoryBarColor(key: string): string {
  return DEFAULT_BAR_COLORS[key] ?? CUSTOM_BAR_COLOR;
}

export function getCategoryLabel(key: string, customCategories?: string[]): string {
  const def = DEFAULT_CATEGORIES.find((c) => c.value === key);
  if (def) return def.label;
  const custom = (customCategories ?? []).find((c) => c === key);
  if (custom) return custom.charAt(0).toUpperCase() + custom.slice(1);
  return key;
}

export function toSlug(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

// Personal finance categories
export interface FinanceCategoryDef {
  value: string;
  label: string;
  // Saved with a category budget, where a device on an older version still shows it. Screens draw `icon`.
  emoji: string;
  icon: LucideIcon;
  color: string;
}

export const EXPENSE_CATEGORIES: FinanceCategoryDef[] = [
  { value: 'food', label: 'Food', emoji: '🍔', icon: Utensils, color: 'text-primary' },
  { value: 'transport', label: 'Transport', emoji: '🚌', icon: Bus, color: 'text-accent' },
  { value: 'shopping', label: 'Shopping', emoji: '🛍️', icon: ShoppingBag, color: 'text-rose' },
  { value: 'bills', label: 'Bills', emoji: '📄', icon: ReceiptText, color: 'text-accent' },
  { value: 'entertainment', label: 'Entertainment', emoji: '🎮', icon: Clapperboard, color: 'text-plum' },
  { value: 'health', label: 'Health', emoji: '💊', icon: HeartPulse, color: 'text-rose' },
  { value: 'education', label: 'Education', emoji: '📚', icon: GraduationCap, color: 'text-plum' },
  { value: 'other', label: 'Other', emoji: '📦', icon: Package, color: 'text-text-secondary' },
];

export const INCOME_CATEGORIES: FinanceCategoryDef[] = [
  { value: 'salary', label: 'Salary', emoji: '💰', icon: Banknote, color: 'text-success' },
  { value: 'freelance', label: 'Freelance', emoji: '💼', icon: BriefcaseBusiness, color: 'text-success' },
  { value: 'gift', label: 'Gift', emoji: '🎁', icon: Gift, color: 'text-success' },
  { value: 'refund', label: 'Refund', emoji: '↩️', icon: Undo2, color: 'text-success' },
  { value: 'other-income', label: 'Other', emoji: '📦', icon: Package, color: 'text-success' },
];

export function getFinanceCategoryDef(value: string): FinanceCategoryDef {
  return (
    EXPENSE_CATEGORIES.find((c) => c.value === value) ??
    INCOME_CATEGORIES.find((c) => c.value === value) ??
    { value, label: value, emoji: '📦', icon: Package, color: 'text-text-secondary' }
  );
}
