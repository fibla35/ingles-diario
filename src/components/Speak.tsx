import { speak } from '../lib/speech';

export default function Speak({ text, label, small, rate }: { text: string; label?: string; small?: boolean; rate?: number }) {
  return (
    <button
      type="button"
      className={`btn ${small ? 'small' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        void speak(text, { rate });
      }}
      aria-label={`Escuchar: ${text}`}
    >
      🔊{label ? ` ${label}` : ''}
    </button>
  );
}
