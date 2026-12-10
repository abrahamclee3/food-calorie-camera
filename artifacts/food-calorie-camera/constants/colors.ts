/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#263226',
    tint: '#68754A',

    // Core surfaces
    background: '#F5F3E8',
    foreground: '#263226',

    // Cards / elevated surfaces
    card: '#FFFDF7',
    cardForeground: '#263226',

    // Primary action color (buttons, links, active states)
    primary: '#68754A',
    primaryForeground: '#FFFDF7',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#E6E8D9',
    secondaryForeground: '#3A4633',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#EAEADF',
    mutedForeground: '#74796D',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#D96B4D',
    accentForeground: '#FFFDF7',

    // Destructive actions (delete, error states)
    destructive: '#B74837',
    destructiveForeground: '#FFFFFF',

    // Borders and input outlines
    border: '#DADCCF',
    input: '#DADCCF',
  },
  dark: {
    text: '#F0F0E6',
    tint: '#B7C58C',
    background: '#1F2821',
    foreground: '#F0F0E6',
    card: '#29352B',
    cardForeground: '#F0F0E6',
    primary: '#B7C58C',
    primaryForeground: '#20291E',
    secondary: '#344235',
    secondaryForeground: '#E3E8D8',
    muted: '#344235',
    mutedForeground: '#A8B09F',
    accent: '#EF9272',
    accentForeground: '#20291E',
    destructive: '#EC7563',
    destructiveForeground: '#FFFFFF',
    border: '#425043',
    input: '#425043',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 20,
};

export default colors;
