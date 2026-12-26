import type { LucideIcon } from 'lucide-react';
import { getFinanceCategoryDef } from '../../utils/categories';

export function IconTile({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span className={'icon-tile ' + color} aria-hidden="true">
      <Icon size={19} />
    </span>
  );
}

export default function CategoryIcon({ category }: { category: string }) {
  const { icon, color } = getFinanceCategoryDef(category);
  return <IconTile icon={icon} color={color} />;
}
