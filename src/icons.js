// Inline SVG icon set — professional, consistent stroke icons (no emoji).
// Each returns an SVG string sized to 1em, currentColor stroke.
const I = (paths, opts={}) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${opts.w||1.6}" stroke-linecap="round" stroke-linejoin="round" class="ic" aria-hidden="true">${paths}</svg>`;

export const icons = {
  stats:   I('<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'),
  ranks:   I('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>'),
  user:    I('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>'),
  back:    I('<path d="M15 18l-6-6 6-6"/>'),
  share:   I('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>'),
  info:    I('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  reset:   I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  clock:   I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  calendar:I('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>'),
  bolt:    I('<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/>'),
  globe:   I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z"/>'),
  medal:   I('<circle cx="12" cy="15" r="6"/><path d="M9 9L7 2h10l-2 7"/><path d="M12 13l1 2 2 .2-1.4 1.4.4 2-2-1-2 1 .4-2L9 15.2l2-.2z"/>'),
  upload:  I('<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>'),
  check:   I('<path d="M20 6L9 17l-5-5"/>'),
  x:       I('<path d="M18 6L6 18M6 6l12 12"/>'),
  trophy:  I('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>'),
  userPlus:I('<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2"/><path d="M18 8v6M15 11h6"/>'),
  sync:    I('<path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>'),
};

// avatar "glyph" icons (used as profile pictures) — geometric, distinct
export const avatarIcons = {
  orbit:   I('<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4"/>', {w:1.4}),
  void:    I('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>', {w:1.4}),
  star:    I('<path d="M12 3l2.5 6H21l-5 4 2 7-6-4.2L6 20l2-7-5-4h6.5z"/>', {w:1.4}),
  spark:   I('<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>', {w:1.4}),
  ring:    I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/>', {w:1.4}),
  triangle:I('<path d="M12 3l9 16H3z"/>', {w:1.4}),
  hexagon: I('<path d="M12 2l8.6 5v10L12 22l-8.6-5V7z"/>', {w:1.4}),
  cross:   I('<path d="M12 3v18M3 12h18"/>', {w:1.8}),
  eye:     I('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>', {w:1.4}),
  moon:    I('<path d="M20 14a8 8 0 1 1-8-11 6 6 0 0 0 8 11z"/>', {w:1.4}),
};
