/**
 * Selectable Winter Snow Globe Scenes, Harmonized Atmosphere Palettes,
 * Adaptive Frosted Panel Themes, and Bespoke Invitation Stationery Styles.
 */

export type SceneId =
  | 'alpine-castle'
  | 'nutcracker-workshop'
  | 'ice-rink-square'
  | 'fireside-tree';

export type InvitationMotif =
  | 'ice-crystal'
  | 'workshop-star'
  | 'twilight-ornament'
  | 'hearth-wreath';

export interface SceneAtmosphere {
  bgColor: string;
  mistPrimary: string;
  mistSecondary: string;
  vignette: string;
  rimBorder: string;
  rimShadow: string;
  cornerStroke: string;
  glitterColors: readonly string[];
  snowOpacityScale: number;
}

export interface ScenePanelTheme {
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  barBg: string;
  barBorder: string;
  surface: string;
  surfaceStrong: string;
  surfaceSoft: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentBorder: string;
  accentLight: string;
  ctaBg: string;
  ctaHover: string;
  ctaIcon: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  divider: string;
  inputBorder: string;
  snowCapTop: string;
  snowCapMid: string;
  snowCapBottom: string;
  snowCapRimTop: string;
  snowCapRimBottom: string;
  snowCapShadow: string;
}

export interface SceneInvitationTheme {
  motif: InvitationMotif;
  themeLabel: string;
  envelopeBack: string;
  envelopeBorder: string;
  envelopeWingLeft: string;
  envelopeWingRight: string;
  envelopePocket: string;
  envelopeLine: string;
  envelopeFlap: string;
  envelopeFlapStroke: string;
  innerCardBg: string;
  innerCardBorder: string;
  sealGradient: string;
  sealBorder: string;
  sealShadow: string;
  sealIconColor: string;
  sealGemFill: string;
  cardOuterBg: string;
  cardOuterBorder: string;
  cardOuterShadow: string;
  cardInnerBorder: string;
  filigreeStroke: string;
  filigreeDot: string;
  kickerColor: string;
  receiverColor: string;
  clueBg: string;
  clueBorder: string;
  confettiColors: readonly string[];
}

export interface SceneDefinition {
  id: SceneId;
  name: string;
  shortName: string;
  subtitle: string;
  swatchColor: string;
  imageSrc: string;
  mobileImageSrc: string;
  thumbSrc: string;
  fallbackImageSrc: string;
  alt: string;
  objectPosition: string;
  atmosphere: SceneAtmosphere;
  panel: ScenePanelTheme;
  invitation: SceneInvitationTheme;
}

export const WINTER_SCENES: readonly SceneDefinition[] = [
  {
    id: 'alpine-castle',
    name: 'Buzdan Şato',
    shortName: 'Buzdan Şato',
    subtitle: 'Buz mavisi masal vadisi ve karlı şato',
    swatchColor: '#38BDF8',
    imageSrc: '/scenes/alpine-castle-desktop.webp',
    mobileImageSrc: '/scenes/alpine-castle-mobile.webp',
    thumbSrc: '/scenes/alpine-castle-thumb.webp',
    fallbackImageSrc: '/winter-scene.png',
    alt: 'İsviçre Alpleri karlı buzdan şato ve kış vadisi manzarası',
    objectPosition: 'object-top',
    atmosphere: {
      bgColor: '#E0F2FE',
      mistPrimary:
        'radial-gradient(ellipse at center, rgba(255,255,255,0.44) 0%, rgba(224,242,254,0.20) 45%, rgba(255,255,255,0) 74%)',
      mistSecondary:
        'radial-gradient(ellipse at center, rgba(248,250,252,0.40) 0%, rgba(186,230,253,0.16) 50%, rgba(255,255,255,0) 75%)',
      vignette:
        'radial-gradient(ellipse 84% 82% at 50% 48%, rgba(255,255,255,0) 58%, rgba(224,242,254,0.24) 84%, rgba(186,230,253,0.42) 100%)',
      rimBorder: 'rgba(255,255,255,0.55)',
      rimShadow:
        'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 0 36px rgba(125,211,252,0.16), 0 0 0 1px rgba(148,163,184,0.12)',
      cornerStroke: 'rgba(255,255,255,0.74)',
      glitterColors: ['#FFFFFF', '#E2E8F0', '#BAE6FD', '#7DD3FC', '#38BDF8'],
      snowOpacityScale: 1,
    },
    panel: {
      cardBg: 'rgba(255, 255, 255, 0.78)',
      cardBorder: 'rgba(255, 255, 255, 0.92)',
      cardShadow: '0 20px 50px rgba(15, 23, 42, 0.12)',
      barBg: 'rgba(255, 255, 255, 0.78)',
      barBorder: 'rgba(255, 255, 255, 0.88)',
      surface: 'rgba(255, 255, 255, 0.82)',
      surfaceStrong: 'rgba(255, 255, 255, 0.96)',
      surfaceSoft: 'rgba(240, 249, 255, 0.88)',
      accent: '#0284C7',
      accentHover: '#0369A1',
      accentSoft: '#E0F2FE',
      accentBorder: '#7DD3FC',
      accentLight: '#38BDF8',
      ctaBg: '#0F172A',
      ctaHover: '#1E293B',
      ctaIcon: '#7DD3FC',
      ink: '#0F172A',
      inkSecondary: '#334155',
      inkMuted: '#475569',
      divider: 'rgba(203, 213, 225, 0.75)',
      inputBorder: '#CBD5E1',
      snowCapTop: '#FFFFFF',
      snowCapMid: '#F8FAFC',
      snowCapBottom: '#E0F2FE',
      snowCapRimTop: '#BAE6FD',
      snowCapRimBottom: '#7DD3FC',
      snowCapShadow: 'rgba(56, 189, 248, 0.22)',
    },
    invitation: {
      motif: 'ice-crystal',
      themeLabel: 'Buz Kristali Davetiyesi',
      envelopeBack: 'linear-gradient(to bottom, #E0F2FE, #BAE6FD)',
      envelopeBorder: 'rgba(148, 163, 184, 0.55)',
      envelopeWingLeft: 'linear-gradient(to bottom right, #F8FAFC, #E2E8F0)',
      envelopeWingRight: 'linear-gradient(to bottom left, #F8FAFC, #E2E8F0)',
      envelopePocket: 'linear-gradient(to top, #FFFFFF, #F8FAFC, #E0F2FE)',
      envelopeLine: '#CBD5E1',
      envelopeFlap: 'linear-gradient(to bottom, #FFFFFF, #F0F9FF, #BAE6FD)',
      envelopeFlapStroke: '#7DD3FC',
      innerCardBg: '#FFFFFF',
      innerCardBorder: 'rgba(186, 230, 253, 0.85)',
      sealGradient: 'linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 48%, #38BDF8 100%)',
      sealBorder: '#FFFFFF',
      sealShadow: '0 8px 22px rgba(2, 132, 199, 0.35), inset 0 2px 4px rgba(255, 255, 255, 0.9)',
      sealIconColor: '#0284C7',
      sealGemFill: '#FEF3C7',
      cardOuterBg: 'linear-gradient(to bottom, #FFFFFF, #F8FAFC, #F0F9FF)',
      cardOuterBorder: '#BAE6FD',
      cardOuterShadow: '0 12px 32px rgba(2, 132, 199, 0.10)',
      cardInnerBorder: 'rgba(186, 230, 253, 0.95)',
      filigreeStroke: '#7DD3FC',
      filigreeDot: '#0284C7',
      kickerColor: '#0284C7',
      receiverColor: '#0F172A',
      clueBg: 'rgba(255, 255, 255, 0.92)',
      clueBorder: 'rgba(186, 230, 253, 0.9)',
      confettiColors: ['#FFFFFF', '#E2E8F0', '#BAE6FD', '#7DD3FC', '#38BDF8', '#FEF3C7'],
    },
  },
  {
    id: 'nutcracker-workshop',
    name: "Noel Baba'nın Atölyesi",
    shortName: 'Atölye',
    subtitle: 'Ahşap fındıkkıranlar & sıcak fener ışığı',
    swatchColor: '#D97706',
    imageSrc: '/scenes/nutcracker-workshop-desktop.webp',
    mobileImageSrc: '/scenes/nutcracker-workshop-mobile.webp',
    thumbSrc: '/scenes/nutcracker-workshop-thumb.webp',
    fallbackImageSrc: '/src/assets/images/nutcracker_workshop_bg_1796246823472.jpg',
    alt: "Ahşap fındıkkıran askerler, mum ışığı ve yılbaşı ağacıyla Noel Baba'nın sıcak atölyesi",
    objectPosition: 'object-center',
    atmosphere: {
      bgColor: '#23160D',
      mistPrimary:
        'radial-gradient(ellipse at center, rgba(254,243,199,0.20) 0%, rgba(217,119,6,0.08) 46%, rgba(254,243,199,0) 74%)',
      mistSecondary:
        'radial-gradient(ellipse at center, rgba(255,251,235,0.16) 0%, rgba(180,83,9,0.08) 52%, rgba(254,243,199,0) 76%)',
      vignette:
        'radial-gradient(ellipse 84% 82% at 50% 48%, rgba(0,0,0,0) 56%, rgba(35,22,13,0.30) 84%, rgba(20,12,6,0.54) 100%)',
      rimBorder: 'rgba(253,230,138,0.36)',
      rimShadow:
        'inset 0 1px 0 rgba(254,243,199,0.48), inset 0 0 34px rgba(217,119,6,0.15), 0 0 0 1px rgba(120,53,15,0.22)',
      cornerStroke: 'rgba(253,230,138,0.55)',
      glitterColors: ['#FEF3C7', '#FCD34D', '#F59E0B', '#FFFBEB', '#FECACA'],
      snowOpacityScale: 0.55,
    },
    panel: {
      cardBg: 'rgba(255, 250, 240, 0.88)',
      cardBorder: 'rgba(252, 211, 77, 0.65)',
      cardShadow: '0 22px 54px rgba(24, 12, 5, 0.44)',
      barBg: 'rgba(255, 249, 237, 0.88)',
      barBorder: 'rgba(252, 211, 77, 0.62)',
      surface: 'rgba(255, 253, 247, 0.88)',
      surfaceStrong: 'rgba(255, 252, 245, 0.97)',
      surfaceSoft: 'rgba(254, 243, 199, 0.62)',
      accent: '#B45309',
      accentHover: '#92400E',
      accentSoft: '#FEF3C7',
      accentBorder: '#F59E0B',
      accentLight: '#FBBF24',
      ctaBg: '#3B1F0E',
      ctaHover: '#522B14',
      ctaIcon: '#FCD34D',
      ink: '#26140A',
      inkSecondary: '#4A2C18',
      inkMuted: '#6B4429',
      divider: 'rgba(217, 169, 107, 0.52)',
      inputBorder: '#DFC096',
      snowCapTop: '#FFFDF7',
      snowCapMid: '#FEF7E4',
      snowCapBottom: '#FDE68A',
      snowCapRimTop: '#F59E0B',
      snowCapRimBottom: '#D97706',
      snowCapShadow: 'rgba(217, 119, 6, 0.24)',
    },
    invitation: {
      motif: 'workshop-star',
      themeLabel: 'Altın Atölye Davetiyesi',
      envelopeBack: 'linear-gradient(to bottom, #FEF3C7, #FCD34D)',
      envelopeBorder: 'rgba(180, 83, 9, 0.42)',
      envelopeWingLeft: 'linear-gradient(to bottom right, #FFFBEB, #F4E2BE)',
      envelopeWingRight: 'linear-gradient(to bottom left, #FFFBEB, #F4E2BE)',
      envelopePocket: 'linear-gradient(to top, #FFFDF7, #FEF7E4, #FDE68A)',
      envelopeLine: '#DFC096',
      envelopeFlap: 'linear-gradient(to bottom, #FFFDF7, #FEF3C7, #FCD34D)',
      envelopeFlapStroke: '#D97706',
      innerCardBg: '#FFFDF7',
      innerCardBorder: 'rgba(217, 119, 6, 0.42)',
      sealGradient: 'linear-gradient(135deg, #FDE68A 0%, #D97706 42%, #991B1B 100%)',
      sealBorder: '#FEF3C7',
      sealShadow: '0 8px 22px rgba(153, 27, 27, 0.36), inset 0 2px 4px rgba(254, 243, 199, 0.75)',
      sealIconColor: '#FFFBEB',
      sealGemFill: '#FDE68A',
      cardOuterBg: 'linear-gradient(to bottom, #FFFDF7, #FEF8E7, #FEF0C7)',
      cardOuterBorder: '#F59E0B',
      cardOuterShadow: '0 12px 32px rgba(180, 83, 9, 0.16)',
      cardInnerBorder: 'rgba(180, 83, 9, 0.38)',
      filigreeStroke: '#D97706',
      filigreeDot: '#991B1B',
      kickerColor: '#B45309',
      receiverColor: '#26140A',
      clueBg: 'rgba(255, 253, 247, 0.94)',
      clueBorder: 'rgba(217, 119, 6, 0.36)',
      confettiColors: ['#FEF3C7', '#FDE68A', '#F59E0B', '#DC2626', '#FFFBEB', '#D97706'],
    },
  },
  {
    id: 'ice-rink-square',
    name: 'Karlı Şehir Meydanı',
    shortName: 'Meydan',
    subtitle: 'Gün batımında canlı buz pateni pisti',
    swatchColor: '#9F1239',
    imageSrc: '/scenes/ice-rink-square-desktop.webp',
    mobileImageSrc: '/scenes/ice-rink-square-mobile.webp',
    thumbSrc: '/scenes/ice-rink-square-thumb.webp',
    fallbackImageSrc: '/src/assets/images/ice_rink_square_bg_1796246829000.jpg',
    alt: 'Gün batımında dev yılbaşı ağacı ve buz pateni yapan insanlarla dolu karlı şehir meydanı',
    objectPosition: 'object-center',
    atmosphere: {
      bgColor: '#334155',
      mistPrimary:
        'radial-gradient(ellipse at center, rgba(254,243,199,0.24) 0%, rgba(186,230,253,0.14) 48%, rgba(255,255,255,0) 76%)',
      mistSecondary:
        'radial-gradient(ellipse at center, rgba(224,242,254,0.22) 0%, rgba(253,224,71,0.09) 50%, rgba(255,255,255,0) 76%)',
      vignette:
        'radial-gradient(ellipse 84% 82% at 50% 48%, rgba(0,0,0,0) 58%, rgba(30,41,59,0.22) 84%, rgba(15,23,42,0.40) 100%)',
      rimBorder: 'rgba(254,249,195,0.44)',
      rimShadow:
        'inset 0 1px 0 rgba(255,255,255,0.62), inset 0 0 36px rgba(253,224,71,0.12), 0 0 0 1px rgba(71,85,105,0.2)',
      cornerStroke: 'rgba(254,243,199,0.64)',
      glitterColors: ['#FEF3C7', '#BAE6FD', '#FFFFFF', '#FDE68A', '#93C5FD'],
      snowOpacityScale: 0.85,
    },
    panel: {
      cardBg: 'rgba(254, 249, 250, 0.86)',
      cardBorder: 'rgba(254, 205, 211, 0.82)',
      cardShadow: '0 22px 54px rgba(30, 27, 58, 0.30)',
      barBg: 'rgba(254, 249, 250, 0.86)',
      barBorder: 'rgba(254, 205, 211, 0.78)',
      surface: 'rgba(255, 252, 253, 0.86)',
      surfaceStrong: 'rgba(255, 253, 254, 0.97)',
      surfaceSoft: 'rgba(255, 241, 242, 0.86)',
      accent: '#9F1239',
      accentHover: '#881337',
      accentSoft: '#FFE4E6',
      accentBorder: '#FDA4AF',
      accentLight: '#FB7185',
      ctaBg: '#1E1B3A',
      ctaHover: '#2E2954',
      ctaIcon: '#FDA4AF',
      ink: '#1E1B2E',
      inkSecondary: '#3F3752',
      inkMuted: '#5C5270',
      divider: 'rgba(226, 194, 206, 0.65)',
      inputBorder: '#DFC5CE',
      snowCapTop: '#FFFFFF',
      snowCapMid: '#FFF5F7',
      snowCapBottom: '#FFE4E6',
      snowCapRimTop: '#FDA4AF',
      snowCapRimBottom: '#F59E0B',
      snowCapShadow: 'rgba(159, 18, 57, 0.18)',
    },
    invitation: {
      motif: 'twilight-ornament',
      themeLabel: 'Gün Batımı Meydan Davetiyesi',
      envelopeBack: 'linear-gradient(to bottom, #FFE4E6, #FECDD3)',
      envelopeBorder: 'rgba(159, 18, 57, 0.36)',
      envelopeWingLeft: 'linear-gradient(to bottom right, #FFF9FA, #F3E3E9)',
      envelopeWingRight: 'linear-gradient(to bottom left, #FFF9FA, #F3E3E9)',
      envelopePocket: 'linear-gradient(to top, #FFFFFF, #FFF5F7, #FFE4E6)',
      envelopeLine: '#E7C7D1',
      envelopeFlap: 'linear-gradient(to bottom, #FFFFFF, #FFF1F2, #FECDD3)',
      envelopeFlapStroke: '#E11D48',
      innerCardBg: '#FFFFFF',
      innerCardBorder: 'rgba(253, 164, 175, 0.85)',
      sealGradient: 'linear-gradient(135deg, #FECDD3 0%, #BE123C 46%, #881337 100%)',
      sealBorder: '#FFF5F7',
      sealShadow: '0 8px 22px rgba(159, 18, 57, 0.38), inset 0 2px 4px rgba(255, 241, 242, 0.72)',
      sealIconColor: '#FFFBEB',
      sealGemFill: '#FDE68A',
      cardOuterBg: 'linear-gradient(to bottom, #FFFFFF, #FFF9FA, #FFF1F2)',
      cardOuterBorder: '#FDA4AF',
      cardOuterShadow: '0 12px 32px rgba(159, 18, 57, 0.12)',
      cardInnerBorder: 'rgba(159, 18, 57, 0.28)',
      filigreeStroke: '#BE123C',
      filigreeDot: '#D97706',
      kickerColor: '#9F1239',
      receiverColor: '#1E1B2E',
      clueBg: 'rgba(255, 255, 255, 0.94)',
      clueBorder: 'rgba(253, 164, 175, 0.7)',
      confettiColors: ['#FFE4E6', '#FDA4AF', '#FEF3C7', '#FDE68A', '#93C5FD', '#FFFFFF'],
    },
  },
  {
    id: 'fireside-tree',
    name: 'Şömine & Yılbaşı Ağacı',
    shortName: 'Şömine',
    subtitle: 'Mum ışığında sıcak yılbaşı salonu',
    swatchColor: '#166534',
    imageSrc: '/scenes/fireside-tree-desktop.webp',
    mobileImageSrc: '/scenes/fireside-tree-mobile.webp',
    thumbSrc: '/scenes/fireside-tree-thumb.webp',
    fallbackImageSrc: '/src/assets/images/fireside_tree_bg_1796246828482.jpg',
    alt: 'Mum ışıklarıyla süslü yılbaşı ağacı ve şömineli sıcak salon',
    objectPosition: 'object-center',
    atmosphere: {
      bgColor: '#29190E',
      mistPrimary:
        'radial-gradient(ellipse at center, rgba(254,243,199,0.22) 0%, rgba(245,158,11,0.09) 48%, rgba(254,243,199,0) 76%)',
      mistSecondary:
        'radial-gradient(ellipse at center, rgba(253,230,138,0.18) 0%, rgba(217,119,6,0.08) 50%, rgba(254,243,199,0) 76%)',
      vignette:
        'radial-gradient(ellipse 84% 82% at 50% 48%, rgba(0,0,0,0) 56%, rgba(41,25,14,0.28) 84%, rgba(24,14,7,0.52) 100%)',
      rimBorder: 'rgba(254,243,199,0.38)',
      rimShadow:
        'inset 0 1px 0 rgba(254,243,199,0.52), inset 0 0 36px rgba(245,158,11,0.14), 0 0 0 1px rgba(120,53,15,0.2)',
      cornerStroke: 'rgba(254,243,199,0.58)',
      glitterColors: ['#FEF3C7', '#FDE68A', '#FBBF24', '#FFFFFF', '#FED7AA'],
      snowOpacityScale: 0.58,
    },
    panel: {
      cardBg: 'rgba(252, 248, 240, 0.88)',
      cardBorder: 'rgba(214, 184, 134, 0.76)',
      cardShadow: '0 22px 54px rgba(24, 14, 7, 0.46)',
      barBg: 'rgba(252, 248, 240, 0.88)',
      barBorder: 'rgba(214, 184, 134, 0.72)',
      surface: 'rgba(255, 253, 248, 0.88)',
      surfaceStrong: 'rgba(255, 253, 249, 0.97)',
      surfaceSoft: 'rgba(236, 246, 238, 0.84)',
      accent: '#166534',
      accentHover: '#14532D',
      accentSoft: '#DCFCE7',
      accentBorder: '#86EFAC',
      accentLight: '#D97706',
      ctaBg: '#1F2F23',
      ctaHover: '#2C4332',
      ctaIcon: '#FDE68A',
      ink: '#1F1A14',
      inkSecondary: '#42382D',
      inkMuted: '#635344',
      divider: 'rgba(204, 184, 152, 0.58)',
      inputBorder: '#D5C3A5',
      snowCapTop: '#FFFDF9',
      snowCapMid: '#FAF3E5',
      snowCapBottom: '#EFE2C6',
      snowCapRimTop: '#D4B27A',
      snowCapRimBottom: '#B45309',
      snowCapShadow: 'rgba(180, 83, 9, 0.22)',
    },
    invitation: {
      motif: 'hearth-wreath',
      themeLabel: 'Şömine & Çam Davetiyesi',
      envelopeBack: 'linear-gradient(to bottom, #F4ECD8, #E2D2B0)',
      envelopeBorder: 'rgba(146, 108, 52, 0.45)',
      envelopeWingLeft: 'linear-gradient(to bottom right, #FCF8EE, #EAE0C8)',
      envelopeWingRight: 'linear-gradient(to bottom left, #FCF8EE, #EAE0C8)',
      envelopePocket: 'linear-gradient(to top, #FFFDF8, #F7F1E2, #EAE0C7)',
      envelopeLine: '#D5C3A5',
      envelopeFlap: 'linear-gradient(to bottom, #FFFDF8, #F6EFE0, #E5D4B0)',
      envelopeFlapStroke: '#B45309',
      innerCardBg: '#FFFDF8',
      innerCardBorder: 'rgba(201, 164, 106, 0.65)',
      sealGradient: 'linear-gradient(135deg, #FEF3C7 0%, #15803D 45%, #14532D 100%)',
      sealBorder: '#FEF3C7',
      sealShadow: '0 8px 22px rgba(20, 83, 45, 0.38), inset 0 2px 4px rgba(254, 243, 199, 0.72)',
      sealIconColor: '#FEF3C7',
      sealGemFill: '#FBBF24',
      cardOuterBg: 'linear-gradient(to bottom, #FFFDF8, #FAF4E6, #F3EAD6)',
      cardOuterBorder: '#C9A46A',
      cardOuterShadow: '0 12px 32px rgba(20, 83, 45, 0.14)',
      cardInnerBorder: 'rgba(22, 101, 52, 0.30)',
      filigreeStroke: '#166534',
      filigreeDot: '#B45309',
      kickerColor: '#166534',
      receiverColor: '#1F2920',
      clueBg: 'rgba(255, 253, 248, 0.94)',
      clueBorder: 'rgba(201, 164, 106, 0.55)',
      confettiColors: ['#FEF3C7', '#FDE68A', '#86EFAC', '#DC2626', '#FBBF24', '#FFFFFF'],
    },
  },
];

/**
 * Generates CSS custom properties for the active scene's panel & accent palette
 * so every frosted panel, control bar, input, and button harmonizes with the backdrop.
 */
export function getSceneCssVariables(scene: SceneDefinition): Record<string, string> {
  const { panel } = scene;
  return {
    '--panel-bg': panel.cardBg,
    '--panel-border': panel.cardBorder,
    '--panel-shadow': panel.cardShadow,
    '--panel-bar-bg': panel.barBg,
    '--panel-bar-border': panel.barBorder,
    '--panel-surface': panel.surface,
    '--panel-surface-strong': panel.surfaceStrong,
    '--panel-surface-soft': panel.surfaceSoft,
    '--panel-accent': panel.accent,
    '--panel-accent-hover': panel.accentHover,
    '--panel-accent-soft': panel.accentSoft,
    '--panel-accent-border': panel.accentBorder,
    '--panel-accent-light': panel.accentLight,
    '--panel-cta-bg': panel.ctaBg,
    '--panel-cta-hover': panel.ctaHover,
    '--panel-cta-icon': panel.ctaIcon,
    '--panel-ink': panel.ink,
    '--panel-ink-secondary': panel.inkSecondary,
    '--panel-ink-muted': panel.inkMuted,
    '--panel-divider': panel.divider,
    '--panel-input-border': panel.inputBorder,
    '--snow-cap-top': panel.snowCapTop,
    '--snow-cap-mid': panel.snowCapMid,
    '--snow-cap-bottom': panel.snowCapBottom,
    '--snow-cap-rim-top': panel.snowCapRimTop,
    '--snow-cap-rim-bottom': panel.snowCapRimBottom,
    '--snow-cap-shadow': panel.snowCapShadow,
  };
}

export const SCENE_IDS: readonly SceneId[] = WINTER_SCENES.map((s) => s.id);
export const DEFAULT_SCENE_ID: SceneId = 'alpine-castle';
const SCENE_STORAGE_KEY = 'kuzey_cekilisi_scene_id';

export function isSceneId(value: string): value is SceneId {
  return WINTER_SCENES.some((s) => s.id === value);
}

export function getSceneIndex(id: string): number {
  const index = WINTER_SCENES.findIndex((s) => s.id === id);
  return index < 0 ? 0 : index;
}

export function getSceneByIndex(index: number): SceneDefinition {
  const len = WINTER_SCENES.length;
  const normalized = ((index % len) + len) % len;
  return WINTER_SCENES[normalized];
}

export function getSceneById(id: string): SceneDefinition {
  return WINTER_SCENES.find((s) => s.id === id) ?? WINTER_SCENES[0];
}

export function getNextSceneId(currentId: SceneId): SceneId {
  const nextIndex = (getSceneIndex(currentId) + 1) % WINTER_SCENES.length;
  return WINTER_SCENES[nextIndex].id;
}

export function getPrevSceneId(currentId: SceneId): SceneId {
  const prevIndex = (getSceneIndex(currentId) - 1 + WINTER_SCENES.length) % WINTER_SCENES.length;
  return WINTER_SCENES[prevIndex].id;
}

export function pickNextVisitSceneId(
  previousId?: string | null,
  randomValue = Math.random(),
): SceneId {
  const candidates =
    previousId && isSceneId(previousId) && SCENE_IDS.length > 1
      ? SCENE_IDS.filter((id) => id !== previousId)
      : SCENE_IDS;
  const clamped = Number.isFinite(randomValue)
    ? Math.min(Math.max(randomValue, 0), 0.999999999)
    : 0;
  const index = Math.floor(clamped * candidates.length);
  return candidates[index] ?? DEFAULT_SCENE_ID;
}

export function pickInitialSceneId(): SceneId {
  let lastSceneId: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      lastSceneId = window.localStorage.getItem(SCENE_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage access
  }

  const nextId = pickNextVisitSceneId(lastSceneId);
  saveSceneId(nextId);
  return nextId;
}

export function loadSavedSceneId(): SceneId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_SCENE_ID;
    }
    const stored = window.localStorage.getItem(SCENE_STORAGE_KEY);
    if (stored && isSceneId(stored)) {
      return stored;
    }
  } catch {
    // Ignore restricted storage access
  }
  return DEFAULT_SCENE_ID;
}

export function saveSceneId(id: SceneId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SCENE_STORAGE_KEY, id);
    }
  } catch {
    // Ignore restricted storage access
  }
}
