// PlayCycle design tokens.
//
// Every color, radius, spacing step, font and glow used by the screens comes from
// one of these theme objects. Screens never hardcode hex values: they read tokens
// through useTheme() / useThemedStyles() from ThemeContext.
//
// Font family names must match the keys loaded in ./fonts.js.

const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };

// Glow helper: a colored drop shadow on iOS + tinted elevation on Android 9+.
const makeGlow = (color, strength = 1) => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.75 * strength,
  shadowRadius: 14 * strength,
  elevation: Math.round(10 * strength),
});

const makeSoftShadow = (color) => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.35,
  shadowRadius: 12,
  elevation: 6,
});

export const arcadeNeon = {
  id: 'arcade',
  name: 'Arcade Neon',
  description: 'Near-black, electric cyan + hot magenta, chunky glowing cards.',
  dark: true,
  statusBar: 'light',
  colors: {
    bg: '#07070D',
    bgAlt: '#0C0C17',
    surface: '#12121F',
    surfaceAlt: '#1A1A2E',
    elevated: '#222240',
    border: '#2A2A4A',
    borderStrong: '#3D3D6B',
    text: '#F4F4FF',
    textSecondary: '#A9A9CC',
    textMuted: '#6E6E94',
    textOnPrimary: '#04040A',
    textOnSecondary: '#FFFFFF',
    primary: '#00F0FF', // electric cyan
    primarySoft: 'rgba(0,240,255,0.14)',
    secondary: '#FF2BD6', // hot magenta
    secondarySoft: 'rgba(255,43,214,0.14)',
    success: '#3DFFB0',
    successSoft: 'rgba(61,255,176,0.14)',
    warning: '#FFD23D',
    danger: '#FF3D6E',
    dangerSoft: 'rgba(255,61,110,0.14)',
    online: '#3DFFB0',
    offline: '#55557A',
    overlay: 'rgba(3,3,8,0.82)',
    artScrim: 'rgba(7,7,13,0.55)',
    tabBar: '#0A0A14',
    tabInactive: '#5E5E85',
    switchTrackOff: '#2A2A4A',
    white: '#FFFFFF',
    black: '#000000',
    // Confetti palette for the pick reveal
    confetti: ['#00F0FF', '#FF2BD6', '#3DFFB0', '#FFD23D', '#FFFFFF'],
  },
  gradients: {
    primary: ['#00F0FF', '#7A5CFF', '#FF2BD6'],
    primaryButton: ['#00F0FF', '#00B8FF'],
    secondaryButton: ['#FF2BD6', '#B620FF'],
    danger: ['#FF3D6E', '#FF2BD6'],
    hero: ['rgba(0,240,255,0.18)', 'rgba(255,43,214,0.10)', 'rgba(7,7,13,0)'],
    screen: ['#0E0E1C', '#07070D'],
    card: ['#16162A', '#101020'],
    // Fades game art into the card so text stays readable
    artScrim: ['rgba(7,7,13,0.15)', 'rgba(7,7,13,0.75)', 'rgba(7,7,13,0.97)'],
    reelFade: ['rgba(7,7,13,1)', 'rgba(7,7,13,0)'],
  },
  radii: { xs: 8, sm: 12, md: 18, lg: 24, xl: 30, pill: 999 },
  spacing,
  fonts: {
    display: 'Orbitron_900Black',
    heading: 'Orbitron_700Bold',
    body: 'Rajdhani_500Medium',
    bodySemi: 'Rajdhani_600SemiBold',
    bodyBold: 'Rajdhani_700Bold',
  },
  // Font sizes are tuned per family: Rajdhani runs small, so body sizes are bumped.
  type: {
    display: { size: 30, letterSpacing: 1.5 },
    title: { size: 20, letterSpacing: 1 },
    section: { size: 13, letterSpacing: 2.5 },
    body: { size: 17 },
    small: { size: 14 },
    tiny: { size: 12 },
    button: { size: 17, letterSpacing: 1.2 },
  },
  effects: {
    glow: true,
    cardBorderWidth: 1.5,
    artBlurRadius: 14,
    artOpacity: 0.45,
    uppercaseButtons: true,
  },
  shadows: {
    glow: makeGlow,
    card: makeSoftShadow('#000000'),
    primaryGlow: makeGlow('#00F0FF', 0.9),
    secondaryGlow: makeGlow('#FF2BD6', 0.9),
  },
};

export const consoleStore = {
  id: 'console',
  name: 'Console Store',
  description: 'Clean dark glass, big game art, one blue accent.',
  dark: true,
  statusBar: 'light',
  colors: {
    bg: '#0A0D13',
    bgAlt: '#0F131B',
    surface: '#151A23',
    surfaceAlt: '#1C222D',
    elevated: '#242B38',
    border: 'rgba(255,255,255,0.08)',
    borderStrong: 'rgba(255,255,255,0.16)',
    text: '#FFFFFF',
    textSecondary: '#B6BECB',
    textMuted: '#6C7585',
    textOnPrimary: '#FFFFFF',
    textOnSecondary: '#FFFFFF',
    primary: '#2F7BFF', // the single accent
    primarySoft: 'rgba(47,123,255,0.16)',
    secondary: '#2F7BFF',
    secondarySoft: 'rgba(47,123,255,0.16)',
    success: '#34C77B',
    successSoft: 'rgba(52,199,123,0.16)',
    warning: '#F2B33D',
    danger: '#F0506E',
    dangerSoft: 'rgba(240,80,110,0.16)',
    online: '#34C77B',
    offline: '#4C5462',
    overlay: 'rgba(5,7,11,0.78)',
    artScrim: 'rgba(10,13,19,0.45)',
    tabBar: 'rgba(14,18,26,0.96)',
    tabInactive: '#6C7585',
    switchTrackOff: '#2A313D',
    white: '#FFFFFF',
    black: '#000000',
    confetti: ['#2F7BFF', '#FFFFFF', '#8FB8FF', '#34C77B'],
  },
  gradients: {
    primary: ['#2F7BFF', '#1C5BD6'],
    primaryButton: ['#3A84FF', '#1F62E0'],
    secondaryButton: ['#2A313D', '#1C222D'],
    danger: ['#F0506E', '#C9374F'],
    hero: ['rgba(47,123,255,0.14)', 'rgba(10,13,19,0)'],
    screen: ['#0F141D', '#0A0D13'],
    card: ['rgba(255,255,255,0.06)', 'rgba(255,255,255,0.03)'],
    artScrim: ['rgba(10,13,19,0)', 'rgba(10,13,19,0.6)', 'rgba(10,13,19,0.96)'],
    reelFade: ['rgba(10,13,19,1)', 'rgba(10,13,19,0)'],
  },
  radii: { xs: 6, sm: 8, md: 12, lg: 16, xl: 20, pill: 999 },
  spacing,
  fonts: {
    display: 'Inter_800ExtraBold',
    heading: 'Inter_700Bold',
    body: 'Inter_400Regular',
    bodySemi: 'Inter_600SemiBold',
    bodyBold: 'Inter_700Bold',
  },
  type: {
    display: { size: 28, letterSpacing: -0.5 },
    title: { size: 19, letterSpacing: -0.2 },
    section: { size: 12, letterSpacing: 1.2 },
    body: { size: 15 },
    small: { size: 13 },
    tiny: { size: 11 },
    button: { size: 15, letterSpacing: 0 },
  },
  effects: {
    glow: false,
    cardBorderWidth: 1,
    artBlurRadius: 22,
    artOpacity: 0.55,
    uppercaseButtons: false,
  },
  shadows: {
    // Console Store keeps glows very subtle
    glow: (color, strength = 1) => makeGlow(color, 0.35 * strength),
    card: makeSoftShadow('#000000'),
    primaryGlow: makeGlow('#2F7BFF', 0.3),
    secondaryGlow: makeGlow('#2F7BFF', 0.3),
  },
};

export const THEMES = { arcade: arcadeNeon, console: consoleStore };
export const THEME_LIST = [arcadeNeon, consoleStore];
export const DEFAULT_THEME_ID = 'arcade';

// Avatar background choices are user data saved on the profile (not theme colors),
// so they stay fixed regardless of the active theme.
export const AVATAR_COLORS = ['#e94560', '#0f3460', '#533483', '#16c79a', '#f5a623', '#3498db'];
