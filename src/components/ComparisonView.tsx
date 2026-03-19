import { useStore } from '../store';
import SegmentSlide from './SegmentSlide';

interface Props {
  fullWidth?: boolean;
}

export default function ComparisonView({ fullWidth }: Props) {
  const { currentEdit, acceptEdit, rejectEdit } = useStore();

  if (!currentEdit || currentEdit.status !== 'reviewing') {
    return null;
  }

  if (fullWidth) {
    return (
      <div className="w-full max-w-4xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Proposed Edit</h3>
          <span className="text-sm text-nlm-text-secondary italic truncate max-w-md">
            "{currentEdit.instruction}"
          </span>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div>
            <span className="text-xs text-nlm-text-secondary uppercase tracking-wide font-medium block mb-2">
              Original
            </span>
            <SegmentSlide segment={currentEdit.originalSegment} isActive={false} />
          </div>
          <div>
            <span className="text-xs text-nlm-blue uppercase tracking-wide font-medium block mb-2">
              Proposed Edit
            </span>
            <SegmentSlide segment={currentEdit.editedSegment} isActive={true} />
          </div>
        </div>

        <div className="flex justify-center gap-4">
          <button
            onClick={acceptEdit}
            className="bg-green-600 hover:bg-green-700 px-8 py-2.5 rounded-full text-sm font-headline font-bold transition-colors text-white"
          >
            Accept Edit
          </button>
          <button
            onClick={rejectEdit}
            className="bg-nlm-surface border border-nlm-border hover:bg-nlm-hover px-8 py-2.5 rounded-full text-sm font-headline font-bold transition-colors text-white"
          >
            Reject
          </button>
        </div>
      </div>
    );
  }

  // Compact sidebar version (fallback)
  return (
    <div className="border border-nlm-border rounded-xl p-4 bg-nlm-surface">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-nlm-text">Proposed Edit</h3>
        <span className="text-xs text-nlm-text-secondary italic truncate max-w-xs">
          "{currentEdit.instruction}"
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <span className="text-[10px] text-nlm-text-secondary uppercase tracking-wide block mb-1.5">
            Original
          </span>
          <SegmentSlide segment={currentEdit.originalSegment} isActive={false} />
        </div>
        <div>
          <span className="text-[10px] text-nlm-text-secondary uppercase tracking-wide block mb-1.5">
            Edited
          </span>
          <SegmentSlide segment={currentEdit.editedSegment} isActive={true} />
        </div>
      </div>

      <div className="flex justify-center gap-3">
        <button
          onClick={acceptEdit}
          className="bg-green-600 hover:bg-green-700 px-5 py-2 rounded-lg text-sm font-medium transition-colors text-white"
        >
          Accept
        </button>
        <button
          onClick={rejectEdit}
          className="bg-nlm-surface border border-nlm-border hover:bg-nlm-hover px-5 py-2 rounded-lg text-sm font-medium transition-colors text-nlm-text"
        >
          Reject
        </button>
      </div>
    </div>
  );
}
