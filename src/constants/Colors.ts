/** "Işıklı Bilet": a dark room lit by the film on screen, where every film is a paper ticket. */
export const Fonts = {
  medium: 'HankenGrotesk_500Medium',
  semibold: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_700Bold',
  ticket: 'BarlowCondensed_800ExtraBold',
};

export const Colors = {
  room: '#0D0E14',
  ink: '#15161C',
  text: '#FFFFFF',
  accent: '#FFD166',
  personA: '#FFD166',
  personB: '#FFB9C8',
  personRing: '#2A2230',
  glass: 'rgba(255, 255, 255, 0.13)',
  track: 'rgba(255, 255, 255, 0.22)',
  outline: 'rgba(255, 255, 255, 0.8)',
  field: 'rgba(0, 0, 0, 0.38)',
  shade: 'rgba(13, 14, 20, 0.4)',
  alert: '#FFD9C7',
  placeholder: '#D9CFE0',
  posterEmpty: 'rgba(21, 22, 28, 0.16)',
};

/** g1 and g2 light the room, `paper` is the ticket, `sat` the ground of a match (white text). */
export const FilmPalettes = {
  drama: { g1: '#A8446A', g2: '#F0913F', paper: '#FFD9C7', sat: '#5B2146' },
  mystery: { g1: '#4C8BA6', g2: '#C23A3A', paper: '#D9EDF4', sat: '#A3222B' },
  comedy: { g1: '#E9A62B', g2: '#2F7A45', paper: '#FFF0B5', sat: '#8A4A12' },
  scifi: { g1: '#17807A', g2: '#FF7A4D', paper: '#CDF2E6', sat: '#0C5F5C' },
  romance: { g1: '#6B3A8A', g2: '#F2934A', paper: '#F4DCF3', sat: '#54246B' },
};

export type FilmPalette = (typeof FilmPalettes)[keyof typeof FilmPalettes];

/** The drawing on the home screen: two people on a sofa in front of a film. */
export const SceneColors = {
  wall: ['#8A3D63', '#3B2048', '#0D0E14'],
  film: ['#FFD9A0', '#F2795B', '#8E3F8C'],
  frame: '#0A0A10',
  sun: '#FFF0CC',
  hillFar: '#5C2466',
  hillNear: '#35133F',
  shelf: '#1B1322',
  sofa: '#17121F',
  sofaEdge: '#B45468',
  armrest: '#211A2B',
  people: '#0D0B13',
  rimLight: '#F39A78',
};
