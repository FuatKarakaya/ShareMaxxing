/**
 * İTÜ ShareMaxxing — design tokens (v2)
 * ─────────────────────────────────────────────────────────────────────────────
 * COLOR — fixed scales
 *   brand 50–950   Deep teal. DEFAULT = 800 #174d49 · dark = 900 #103b38
 *   mint 50–950    Fresh mint. DEFAULT = 200 #c9f3b5
 *   ink 50–950     Teal-tinted neutrals (50 = old surface, 200 = old line, 600 = old muted)
 *   success · warning · danger · info   50–950 status scales
 *
 * COLOR — semantic (CSS variables in src/index.css; flip with <html class="dark">)
 *   surface        page background          card            raised surfaces, inputs
 *   subtle         quiet fills, hovers      line / line-strong   hairlines / control borders (3:1)
 *   ink            primary text (DEFAULT)   muted           secondary text
 *   primary · primary-hover · primary-fg    main action fill and the text on it
 *   accent         links, eyebrows, active nav text
 *   ring           focus indicator
 *   {brand|success|warning|danger|info}-{soft|fg|line|solid}
 *     soft = tinted background · fg = text on soft · line = border on soft · solid = icons, dots
 *   Prefer semantic tokens in components so dark mode works without dark: variants.
 *
 * TYPE       font-sans (system stack) · font-display (headings) · font-mono
 *            text-eyebrow 12 · text-caption 13 · text-body 16 · text-lead 18
 *            text-title-sm 18 · text-title 22 · text-title-lg 28 · text-display (fluid 32–52)
 * RADIUS     rounded-control 12px (buttons, inputs) · rounded-card 20px (cards, panels) · rounded-4xl 32px
 * ELEVATION  shadow-elev-1 resting · shadow-elev-2 hover/raised · shadow-elev-3 popover/modal
 *            shadow-button · shadow-button-hover · shadow-control (inset, inputs)
 * MOTION     animate-fade-in · animate-fade-up · animate-pop · animate-spinner · animate-shimmer (used by .skeleton)
 *            animate-page-in (main content) · animate-menu-in (mobile menu) · animate-nav-pill (active nav link)
 *            animate-float (tickets) · animate-draw (SVG check stroke, pathLength=1) · animate-route-pulse (route dots, 2.4 s) · animate-beacon (pin ping) · animate-spin-slow (14 s) · animate-bell (notification bell, once)
 *            — shell animations use fill-mode `backwards`, so no transform is left behind to trap position:fixed children
 *            ease-out-expo · ease-spring — all motion is neutralised under prefers-reduced-motion
 * IMAGERY    bg-brand-hero (teal gradient + mint glow) · bg-mint-glow · bg-route-dash (dashed “road”, uses currentColor)
 *            .page-backdrop · .page-grid (index.css, used by PageLayout)
 */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`
const tone = (name) => ({
  soft: token(`${name}-soft`),
  fg: token(`${name}-fg`),
  line: token(`${name}-line`),
  solid: token(`${name}-solid`),
})

const systemSans = [
  'ui-sans-serif',
  'system-ui',
  '-apple-system',
  'BlinkMacSystemFont',
  '"Segoe UI"',
  'Roboto',
  '"Helvetica Neue"',
  'Arial',
  '"Noto Sans"',
  'sans-serif',
]

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: systemSans,
        display: ['"Segoe UI Variable Display"', ...systemSans],
        mono: ['ui-monospace', '"Cascadia Code"', '"SF Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        eyebrow: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0.08em', fontWeight: '700' }],
        caption: ['0.8125rem', { lineHeight: '1.25rem' }],
        body: ['1rem', { lineHeight: '1.625rem' }],
        lead: ['1.125rem', { lineHeight: '1.75rem' }],
        'title-sm': ['1.125rem', { lineHeight: '1.5rem', letterSpacing: '-0.01em', fontWeight: '600' }],
        title: ['1.375rem', { lineHeight: '1.75rem', letterSpacing: '-0.015em', fontWeight: '700' }],
        'title-lg': ['1.75rem', { lineHeight: '2.125rem', letterSpacing: '-0.02em', fontWeight: '700' }],
        display: ['clamp(2rem, 1.4rem + 2.6vw, 3.25rem)', { lineHeight: '1.06', letterSpacing: '-0.03em', fontWeight: '800' }],
      },
      colors: {
        brand: {
          DEFAULT: '#174d49',
          dark: '#103b38',
          50: '#eef8f6',
          100: '#d6eee9',
          200: '#addcd3',
          300: '#7ec4b8',
          400: '#4fa697',
          500: '#2f8a7c',
          600: '#217469',
          700: '#1c5e56',
          800: '#174d49',
          900: '#103b38',
          950: '#082321',
          ...tone('brand'),
        },
        mint: {
          DEFAULT: '#c9f3b5',
          50: '#f4fdf0',
          100: '#e6fbdc',
          200: '#c9f3b5',
          300: '#a8e78d',
          400: '#84d465',
          500: '#62b844',
          600: '#4a9632',
          700: '#3a7529',
          800: '#315d25',
          900: '#2a4d22',
          950: '#13290e',
        },
        ink: {
          DEFAULT: token('ink'),
          50: '#f5f7f6',
          100: '#ecf1ef',
          200: '#dde5e2',
          300: '#c3cfcb',
          400: '#95a6a4',
          500: '#6b7f82',
          600: '#52656c',
          700: '#3d5057',
          800: '#2a3f46',
          900: '#172e35',
          950: '#0c1b20',
        },
        success: {
          50: '#ecfbf2', 100: '#d2f5e0', 200: '#a6eac3', 300: '#6fd79e', 400: '#3fbf7a', 500: '#1ea362',
          600: '#0f8a4f', 700: '#0b6e40', 800: '#0c5735', 900: '#0b472d', 950: '#032818',
          ...tone('success'),
        },
        warning: {
          50: '#fff8eb', 100: '#feefc7', 200: '#fddc8a', 300: '#fbc54d', 400: '#f5ab1f', 500: '#e08d07',
          600: '#b86f04', 700: '#8a4b05', 800: '#723c0b', 900: '#5e320d', 950: '#361902',
          ...tone('warning'),
        },
        danger: {
          50: '#fef3f2', 100: '#fee4e2', 200: '#fecdca', 300: '#fba8a2', 400: '#f4766d', 500: '#e5483d',
          600: '#c9302c', 700: '#a8231f', 800: '#8a1f1c', 900: '#731f1d', 950: '#3e0b0a',
          ...tone('danger'),
        },
        info: {
          50: '#eff6ff', 100: '#dceafe', 200: '#bdd8fd', 300: '#8fbcfa', 400: '#5f97ec', 500: '#3c78dd',
          600: '#2a63b8', 700: '#1f4f94', 800: '#1e4379', 900: '#1d3a63', 950: '#13233d',
          ...tone('info'),
        },
        surface: token('surface'),
        card: token('card'),
        subtle: token('subtle'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        muted: token('muted'),
        primary: { DEFAULT: token('primary'), hover: token('primary-hover'), fg: token('on-primary') },
        accent: token('accent'),
        ring: token('ring'),
      },
      borderColor: { DEFAULT: 'rgb(var(--c-line))' },
      borderRadius: {
        control: '0.75rem',
        card: '1.25rem',
        '4xl': '2rem',
      },
      boxShadow: {
        'elev-1': '0 1px 2px rgb(16 40 44 / 0.04), 0 1px 3px rgb(16 40 44 / 0.06)',
        'elev-2': '0 1px 2px rgb(16 40 44 / 0.04), 0 4px 10px -2px rgb(16 40 44 / 0.08), 0 12px 24px -8px rgb(16 40 44 / 0.10)',
        'elev-3': '0 2px 4px rgb(16 40 44 / 0.04), 0 12px 24px -6px rgb(16 40 44 / 0.12), 0 32px 56px -16px rgb(16 40 44 / 0.20)',
        button: 'inset 0 1px 0 rgb(255 255 255 / 0.14), 0 1px 2px rgb(8 35 33 / 0.24)',
        'button-hover': 'inset 0 1px 0 rgb(255 255 255 / 0.14), 0 2px 4px rgb(8 35 33 / 0.16), 0 6px 14px -4px rgb(8 35 33 / 0.32)',
        control: 'inset 0 1px 2px rgb(16 40 44 / 0.05)',
      },
      backgroundImage: {
        'brand-hero':
          'radial-gradient(120% 90% at 100% 0%, rgb(201 243 181 / 0.22) 0%, transparent 55%), linear-gradient(155deg, #1c5e56 0%, #174d49 45%, #103b38 100%)',
        'mint-glow': 'radial-gradient(60% 60% at 50% 0%, rgb(201 243 181 / 0.45), transparent 70%)',
        'route-dash': 'repeating-linear-gradient(90deg, currentColor 0 12px, transparent 12px 22px)',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '60%': { opacity: '1', transform: 'scale(1.015)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        spinner: { to: { transform: 'rotate(360deg)' } },
        'page-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        'menu-in': { from: { opacity: '0', transform: 'translateY(-6px) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        'nav-pill': { from: { opacity: '0.4', transform: 'scale(0.94)' }, to: { opacity: '1', transform: 'none' } },
        float: { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        'route-pulse': { '0%, 100%': { opacity: '0.25' }, '50%': { opacity: '1' } },
        beacon: { '0%': { opacity: '0.6', transform: 'scale(1)' }, '100%': { opacity: '0', transform: 'scale(2.6)' } },
        draw: { from: { strokeDashoffset: '1' }, to: { strokeDashoffset: '0' } },
        'bell-ring': { '0%, 100%': { transform: 'rotate(0)' }, '15%': { transform: 'rotate(14deg)' }, '30%': { transform: 'rotate(-12deg)' }, '45%': { transform: 'rotate(8deg)' }, '60%': { transform: 'rotate(-5deg)' }, '75%': { transform: 'rotate(2deg)' } },
      },
      animation: {
        'fade-in': 'fade-in 200ms ease-out both',
        'fade-up': 'fade-up 320ms cubic-bezier(0.16, 1, 0.3, 1) both',
        pop: 'pop 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
        shimmer: 'shimmer 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        spinner: 'spinner 0.7s linear infinite',
        'page-in': 'page-in 420ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        'menu-in': 'menu-in 240ms cubic-bezier(0.16, 1, 0.3, 1) backwards',
        'nav-pill': 'nav-pill 280ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards',
        float: 'float 6s ease-in-out infinite',
        'route-pulse': 'route-pulse 2.4s ease-in-out infinite',
        beacon: 'beacon 2.4s cubic-bezier(0, 0, 0.2, 1) infinite',
        'spin-slow': 'spinner 14s linear infinite',
        draw: 'draw 520ms 180ms cubic-bezier(0.16, 1, 0.3, 1) both',
        bell: 'bell-ring 1.2s ease-in-out 1',
      },
    },
  },
  plugins: [],
}
