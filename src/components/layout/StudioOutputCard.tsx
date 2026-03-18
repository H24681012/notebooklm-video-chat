interface Props {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
}

export default function StudioOutputCard({ icon, label, onClick }: Props) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-2 p-3 rounded-lg hover:bg-slate-800 transition-colors text-slate-300 hover:text-white group"
    >
      {icon}
      <span className="text-xs text-center leading-tight">{label}</span>
    </button>
  );
}
