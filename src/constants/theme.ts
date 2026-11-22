/** The single source of colour for the app. Dark only: there is no light theme. */
export const Colors = {
  /** Every screen background */
  background: '#0B0B0C',
  /** Card front and back surface */
  card: '#EFE9DC',
  /** Lines, glyphs and text on cards */
  ink: '#141414',
  /** Accent: one element per card face, order numbers, primary button */
  gold: '#C8A24A',
  /** Secondary text on the black background */
  muted: '#8A857A',
} as const;

/** Card geometry: width : height = 7 : 12. */
export const CARD_ASPECT = 7 / 12;

/** Most cards that can be pulled in one round. */
export const MAX_CARDS = 12;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
} as const;

/** Uppercase, letter-spaced system text used for buttons. */
export const ButtonText = {
  fontSize: 13,
  fontWeight: '600',
  letterSpacing: 2.5,
  textTransform: 'uppercase',
} as const;

/** The gold order number above a card. Its size and row height follow the card. */
export const OrderNumberText = {
  textAlign: 'center',
  color: Colors.gold,
  fontWeight: '600',
  fontVariant: ['tabular-nums'],
} as const;
