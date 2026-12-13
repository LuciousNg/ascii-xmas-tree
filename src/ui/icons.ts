// Inline SVG icons (stroke uses currentColor). Static strings, no user data.

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON_SOUND_ON = svg(
  '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>'
);

export const ICON_SOUND_OFF = svg('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6"/><path d="M22 9l-5 6"/>');

/** Sheet of paper with lines of text. */
export const ICON_LIST = svg(
  '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 11h7"/><path d="M9 14h7"/><path d="M9 17h5"/>'
);

/** Small tree with a color drop. */
export const ICON_THEME = svg(
  '<path d="M9 3l-5 8h3l-4 6h12l-4-6h3z"/><path d="M9 17v3"/><path d="M19 12c1.2 1.6 2 2.8 2 3.8a2 2 0 0 1-4 0c0-1 .8-2.2 2-3.8z"/>'
);

export const ICON_REPLAY = svg('<path d="M4 4v6h6"/><path d="M5.5 15a7 7 0 1 0 1.6-7.3L4 10"/>');

export const ICON_CAMERA = svg('<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3z"/>');

export const ICON_CHEVRON_LEFT = svg('<path d="M15 6l-6 6 6 6"/>');

export const ICON_CLOSE = svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>');
