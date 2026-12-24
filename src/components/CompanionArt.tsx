import type { QuestBoardModel } from '../hooks/useQuests';
import type { Outfit } from '../types';
import { portraitPath } from '../utils/adventure';

export function Aura({ id }: { id: string }) {
  if (id === 'clear') return null;
  return (
    <span className={'aura ' + id} aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 23 + 4) % 100) + '%',
            top: ((i * 37 + 7) % 100) + '%',
            animationDelay: -i * 0.65 + 's',
          }}
        />
      ))}
    </span>
  );
}

export function CompanionArt({ board, outfit, aura }: { board: QuestBoardModel; outfit?: Outfit; aura?: string }) {
  const { adventure } = board;
  const { companion } = adventure;
  const src = outfit ? portraitPath(companion, outfit) : adventure.portrait;
  return (
    <>
      <img key={src} className={'buddy ' + companion} src={src} alt="" />
      <Aura id={aura ?? adventure.aura.id} />
    </>
  );
}
