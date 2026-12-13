// Inline SVG icons: one set, 1.5px stroke in currentColor. Static strings, no user data.

const svg = (body: string, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${(1.5 * 24) / size}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON_SOUND_ON = svg(
  '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>'
);

export const ICON_SOUND_OFF = svg('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6"/><path d="M22 9l-5 6"/>');

/** Sheet of paper with lines of text. */
export const ICON_LIST = svg(
  '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 11h7"/><path d="M9 14h7"/><path d="M9 17h5"/>'
);

/** Small tree. */
export const ICON_THEME = svg('<path d="M12 3l-6 9h3l-4 6h14l-4-6h3z"/><path d="M12 18v3"/>');

export const ICON_REPLAY = svg('<path d="M4 4v6h6"/><path d="M5.5 15a7 7 0 1 0 1.6-7.3L4 10"/>');

export const ICON_CAMERA = svg('<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3z"/>');

export const ICON_CHEVRON_LEFT = svg('<path d="M15 6l-6 6 6 6"/>', 12);

export const ICON_CLOSE = svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>');
