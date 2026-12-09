const SHAPES = {
  plus: 'M12 5v14M5 12h14',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  play: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 8l6 4-6 4z',
};

/**
 * A small cyan line icon for lobby buttons.
 * @param props Which icon.
 * @returns SVG element.
 */
export function LineIcon({ name }: { name: keyof typeof SHAPES }) {
  return (
    <svg className="lobby-line-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[name]} />
    </svg>
  );
}
