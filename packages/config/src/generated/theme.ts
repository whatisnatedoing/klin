// GENERATED FILE. Do not edit. Source: packages/config/src/tokens.json. Run: node packages/config/scripts/generate-tokens.mjs

export const lightColors = {
  "bgCanvas": "#F6EDE7",
  "bgSunken": "#EFE3DA",
  "bgRaised": "#FFFBF8",
  "bgInverse": "#17151C",
  "bgElevated": "#FFFBF8",
  "textPrimary": "#17151C",
  "textSecondary": "#5A545E",
  "textTertiary": "#6B646C",
  "textInverse": "#F6EDE7",
  "textDisabled": "#8F8789",
  "textOnGlow": "#3B363E",
  "borderSubtle": "#E4D7CE",
  "borderStrong": "#8F8289",
  "borderFocus": "#17151C",
  "roseFill": "#F4B8C5",
  "roseOnFill": "#17151C",
  "roseText": "#9B3A52",
  "roseSubtle": "#FBE3E8",
  "roseBand": "#F8D5DD",
  "terracottaFill": "#E9A77E",
  "terracottaOnFill": "#17151C",
  "terracottaText": "#8F4720",
  "terracottaSubtle": "#F8E1D2",
  "sageFill": "#8D9B85",
  "sageOnFill": "#17151C",
  "sageText": "#4A5B43",
  "sageSubtle": "#E3E8DE",
  "actionPrimaryBg": "#17151C",
  "actionPrimaryText": "#F6EDE7",
  "actionPrimaryPressed": "#2B2832",
  "actionSecondaryBg": "transparent",
  "actionSecondaryText": "#17151C",
  "actionSecondaryBorder": "#8F8289",
  "actionSecondaryPressed": "#EFE3DA",
  "actionDisabledBg": "#E8DDD5",
  "actionDisabledText": "#8F8789",
  "statusSuccessText": "#3F6B3A",
  "statusSuccessBg": "#E3E8DE",
  "statusWarningText": "#7F5210",
  "statusWarningBg": "#F8E8C8",
  "statusErrorText": "#A8322B",
  "statusErrorBg": "#F8DAD6"
} as const;

export const darkColors = {
  "bgCanvas": "#17151C",
  "bgSunken": "#110F15",
  "bgRaised": "#221F28",
  "bgElevated": "#2B2832",
  "bgInverse": "#F6EDE7",
  "textPrimary": "#F6EDE7",
  "textSecondary": "#BDB4B8",
  "textTertiary": "#9A9199",
  "textInverse": "#17151C",
  "textDisabled": "#6B6572",
  "textOnGlow": "#BDB4B8",
  "borderSubtle": "#2B2832",
  "borderStrong": "#6B6572",
  "borderFocus": "#F4B8C5",
  "roseFill": "#F4B8C5",
  "roseOnFill": "#17151C",
  "roseText": "#F4B8C5",
  "roseSubtle": "#3A2530",
  "roseBand": "#4A2D3A",
  "terracottaFill": "#E9A77E",
  "terracottaOnFill": "#17151C",
  "terracottaText": "#E9A77E",
  "terracottaSubtle": "#3A2A22",
  "sageFill": "#8D9B85",
  "sageOnFill": "#17151C",
  "sageText": "#A9B8A0",
  "sageSubtle": "#262D24",
  "actionPrimaryBg": "#F6EDE7",
  "actionPrimaryText": "#17151C",
  "actionPrimaryPressed": "#E4D7CE",
  "actionSecondaryBg": "transparent",
  "actionSecondaryText": "#F6EDE7",
  "actionSecondaryBorder": "#6B6572",
  "actionSecondaryPressed": "#2B2832",
  "actionDisabledBg": "#2B2832",
  "actionDisabledText": "#6B6572",
  "statusSuccessText": "#A9C9A0",
  "statusSuccessBg": "#262D24",
  "statusWarningText": "#E6B65C",
  "statusWarningBg": "#3A2F18",
  "statusErrorText": "#F0928A",
  "statusErrorBg": "#3D211F"
} as const;

export type ColorToken = keyof typeof lightColors;
export type Colors = { readonly [K in ColorToken]: string };

export const brand = {
  "ink": "#17151C",
  "rose": "#F4B8C5",
  "terracotta": "#E9A77E",
  "cream": "#F6EDE7",
  "sage": "#8D9B85"
} as const;

export const fonts = {
  ui: 'DM Sans',
  editorial: 'Outfit',
  weights: {"regular":400,"medium":500,"bold":700,"semibold":600},
} as const;

export const type = {
  "display": {
    "size": 40,
    "line": 44,
    "font": "editorial",
    "weight": 600,
    "tracking": -0.5
  },
  "title1": {
    "size": 34,
    "line": 38,
    "font": "editorial",
    "weight": 600,
    "tracking": -0.3
  },
  "numeral": {
    "size": 72,
    "line": 68,
    "font": "editorial",
    "weight": 600,
    "tracking": -1
  },
  "title2": {
    "size": 22,
    "line": 28,
    "font": "ui",
    "weight": 700,
    "tracking": -0.2
  },
  "title3": {
    "size": 18,
    "line": 24,
    "font": "ui",
    "weight": 700,
    "tracking": 0
  },
  "body": {
    "size": 16,
    "line": 24,
    "font": "ui",
    "weight": 400,
    "tracking": 0
  },
  "bodyStrong": {
    "size": 16,
    "line": 24,
    "font": "ui",
    "weight": 500,
    "tracking": 0
  },
  "small": {
    "size": 14,
    "line": 20,
    "font": "ui",
    "weight": 400,
    "tracking": 0
  },
  "caption": {
    "size": 12,
    "line": 16,
    "font": "ui",
    "weight": 500,
    "tracking": 0.2
  },
  "letter": {
    "size": 20,
    "line": 32,
    "font": "editorial",
    "weight": 400,
    "tracking": 0
  }
} as const;
export const space = {"0":0,"1":4,"2":8,"3":12,"4":16,"5":24,"6":32,"7":48,"8":64,"9":96} as const;
export const radius = {"none":0,"sm":4,"md":8,"lg":12,"xl":16,"card":22,"tile":24,"hero":28,"pill":9999,"avatar":9999} as const;
export const size = {"touchMin":44,"icon":24,"iconSmall":20,"avatarSm":32,"avatarMd":48,"avatarLg":96,"borderHairline":1} as const;
export const motion = {"duration":{"instant":100,"quick":160,"base":240,"slow":400},"easing":{"standard":[0.2,0,0,1],"decelerate":[0,0,0,1],"accelerate":[0.3,0,1,1]}} as const;
export const glow = {"$note":"The one soft light on a screen. Only brand colours. Text on it is text.onGlow or text.primary. Never animated.","light":{"base":"#FBEFE8","core":"#FFF1E8","rose":"#F4B8C5","terracotta":"#E9A77E","sage":"#8D9B85"},"dark":{"base":"#221F28","core":"#FFE9DA","rose":"#F4B8C5","terracotta":"#E9A77E","sage":"#8D9B85"}} as const;
export const floatShadow = {"light":{"color":"#17151C","opacity":0.1,"offsetY":12,"radius":32,"elevation":8},"dark":{"color":"#000000","opacity":0.35,"offsetY":12,"radius":32,"elevation":8}} as const;

export const theme = { light: lightColors, dark: darkColors, brand, fonts, type, space, radius, size, motion, glow, floatShadow } as const;
export type Theme = typeof theme;
