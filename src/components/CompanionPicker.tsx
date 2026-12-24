import { Check } from 'lucide-react';
import type { Companion } from '../types';
import { companions } from '../utils/companions';

interface Props {
  selected: Companion;
  onSelect: (id: Companion) => void;
}

export default function CompanionPicker({ selected, onSelect }: Props) {
  return (
    <div className="companions" role="group" aria-label="Companion">
      {Object.values(companions).map(({ id, name, role }) => (
        <button
          type="button"
          key={id}
          title={name + ' the ' + role}
          aria-pressed={selected === id}
          onClick={() => onSelect(id)}
          className={'portrait ' + id}
        >
          <img src={'/art/' + id + '.webp'} alt="" />
          <span>{name}</span>
          {selected === id && (
            <i>
              <Check size={13} strokeWidth={3.5} />
            </i>
          )}
        </button>
      ))}
    </div>
  );
}
