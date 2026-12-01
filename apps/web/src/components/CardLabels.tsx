import { useWorkspace } from '../workspace.tsx';
import { LabelChip } from './ui.tsx';

export function CardLabels({ ids }: { ids: string[] }) {
  const labels = useWorkspace().board?.labels.filter((l) => ids.includes(l.id)) ?? [];
  if (!labels.length) return null;
  return <span className="row">{labels.map((l) => <LabelChip key={l.id} label={l} />)}</span>;
}
