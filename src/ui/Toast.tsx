interface Props {
  message: string | null;
  raised?: boolean;
}

export function Toast({ message, raised }: Props) {
  return (
    <div
      className={`toast ${message ? 'is-visible' : ''} ${raised ? 'is-raised' : ''}`}
      role="status"
      aria-live="polite"
    >
      {message}
    </div>
  );
}
