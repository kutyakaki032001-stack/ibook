/**
 * Authentic 77-key Apple iBook G3 Clamshell (1999) US-ANSI Keyboard Layout.
 *
 * Units are in "key units" (1u = 1.81 cm pitch, gap = 0.11 cm).
 * Total width = 14.25u (~25.8 cm), total height = 5.45u (~9.9 cm).
 * Matches reference photo apple_ibook_g3_portable_laptop_009_26871586.webp.
 */

export interface KeyDef {
  id: string;
  row: number;
  x: number; // left edge in u
  y: number; // top edge in u
  w: number; // width in u
  h: number; // height in u
  primary?: string;
  shift?: string;
  fnLabel?: string; // rendered in Tangerine orange
  fnIcon?: 'brightDown' | 'brightUp' | 'volDown' | 'volUp' | 'mute' | 'apple' | 'cmd' | 'arrowUp' | 'arrowDown' | 'arrowLeft' | 'arrowRight';
  align?: 'center' | 'left' | 'bottomLeft' | 'bottomRight';
  atlasIndex: number;
}

const RAW_ROWS: Array<{
  h: number;
  keys: Array<Omit<KeyDef, 'row' | 'x' | 'y' | 'h' | 'atlasIndex'>>;
}> = [
  // Row 0: Function keys (half-height ~0.62u)
  {
    h: 0.62,
    keys: [
      { id: 'esc', w: 1.0, primary: 'esc', align: 'center' },
      { id: 'f1', w: 1.0, fnLabel: 'F1', fnIcon: 'brightDown', align: 'center' },
      { id: 'f2', w: 1.0, fnLabel: 'F2', fnIcon: 'brightUp', align: 'center' },
      { id: 'f3', w: 1.0, fnLabel: 'F3', fnIcon: 'volDown', align: 'center' },
      { id: 'f4', w: 1.0, fnLabel: 'F4', fnIcon: 'volUp', align: 'center' },
      { id: 'f5', w: 1.0, primary: 'num\nlock', fnLabel: 'F5', align: 'center' },
      { id: 'f6', w: 1.0, fnLabel: 'F6', fnIcon: 'mute', align: 'center' },
      { id: 'f7', w: 1.0, fnLabel: 'F7', align: 'center' },
      { id: 'f8', w: 1.0, fnLabel: 'F8', align: 'center' },
      { id: 'f9', w: 1.0, fnLabel: 'F9', align: 'center' },
      { id: 'f10', w: 1.0, fnLabel: 'F10', align: 'center' },
      { id: 'f11', w: 1.0, fnLabel: 'F11', align: 'center' },
      { id: 'f12', w: 1.0, fnLabel: 'F12', align: 'center' },
      { id: 'eject', w: 1.25, primary: '⏏', align: 'center' },
    ],
  },
  // Row 1: Numbers
  {
    h: 0.94,
    keys: [
      { id: 'grave', w: 1.0, primary: '`', shift: '~' },
      { id: '1', w: 1.0, primary: '1', shift: '!' },
      { id: '2', w: 1.0, primary: '2', shift: '@' },
      { id: '3', w: 1.0, primary: '3', shift: '#' },
      { id: '4', w: 1.0, primary: '4', shift: '$' },
      { id: '5', w: 1.0, primary: '5', shift: '%' },
      { id: '6', w: 1.0, primary: '6', shift: '^' },
      { id: '7', w: 1.0, primary: '7', shift: '&', fnLabel: '7' },
      { id: '8', w: 1.0, primary: '8', shift: '*', fnLabel: '8' },
      { id: '9', w: 1.0, primary: '9', shift: '(', fnLabel: '9' },
      { id: '0', w: 1.0, primary: '0', shift: ')', fnLabel: '/' },
      { id: 'minus', w: 1.0, primary: '-', shift: '_' },
      { id: 'equal', w: 1.0, primary: '=', shift: '+' },
      { id: 'delete', w: 1.25, primary: 'delete', align: 'bottomRight' },
    ],
  },
  // Row 2: QWERTY
  {
    h: 0.94,
    keys: [
      { id: 'tab', w: 1.45, primary: 'tab', align: 'bottomLeft' },
      { id: 'q', w: 1.0, primary: 'Q' },
      { id: 'w', w: 1.0, primary: 'W' },
      { id: 'e', w: 1.0, primary: 'E' },
      { id: 'r', w: 1.0, primary: 'R' },
      { id: 't', w: 1.0, primary: 'T' },
      { id: 'y', w: 1.0, primary: 'Y' },
      { id: 'u', w: 1.0, primary: 'U', fnLabel: '4' },
      { id: 'i', w: 1.0, primary: 'I', fnLabel: '5' },
      { id: 'o', w: 1.0, primary: 'O', fnLabel: '6' },
      { id: 'p', w: 1.0, primary: 'P', fnLabel: '*' },
      { id: 'lbracket', w: 1.0, primary: '[', shift: '{' },
      { id: 'rbracket', w: 1.0, primary: ']', shift: '}' },
      { id: 'backslash', w: 0.8, primary: '\\', shift: '|' },
    ],
  },
  // Row 3: ASDF
  {
    h: 0.94,
    keys: [
      { id: 'caps', w: 1.7, primary: 'caps lock', align: 'bottomLeft' },
      { id: 'a', w: 1.0, primary: 'A' },
      { id: 's', w: 1.0, primary: 'S' },
      { id: 'd', w: 1.0, primary: 'D' },
      { id: 'f', w: 1.0, primary: 'F' },
      { id: 'g', w: 1.0, primary: 'G' },
      { id: 'h', w: 1.0, primary: 'H' },
      { id: 'j', w: 1.0, primary: 'J', fnLabel: '1' },
      { id: 'k', w: 1.0, primary: 'K', fnLabel: '2' },
      { id: 'l', w: 1.0, primary: 'L', fnLabel: '3' },
      { id: 'semi', w: 1.0, primary: ';', shift: ':' },
      { id: 'quote', w: 1.0, primary: "'", shift: '"' },
      { id: 'return', w: 1.55, primary: 'return', shift: 'enter', align: 'bottomRight' },
    ],
  },
  // Row 4: ZXCV
  {
    h: 0.94,
    keys: [
      { id: 'lshift', w: 2.15, primary: 'shift', align: 'bottomLeft' },
      { id: 'z', w: 1.0, primary: 'Z' },
      { id: 'x', w: 1.0, primary: 'X' },
      { id: 'c', w: 1.0, primary: 'C' },
      { id: 'v', w: 1.0, primary: 'V' },
      { id: 'b', w: 1.0, primary: 'B' },
      { id: 'n', w: 1.0, primary: 'N' },
      { id: 'm', w: 1.0, primary: 'M', fnLabel: '0' },
      { id: 'comma', w: 1.0, primary: ',', shift: '<' },
      { id: 'period', w: 1.0, primary: '.', shift: '>' },
      { id: 'slash', w: 1.0, primary: '/', shift: '?', fnLabel: '+' },
      { id: 'rshift', w: 2.1, primary: 'shift', align: 'bottomRight' },
    ],
  },
];

export const KEYBOARD_TOTAL_W_U = 14.25;
export const KEYBOARD_TOTAL_H_U = 5.42;

export function buildKeyboardLayout(): KeyDef[] {
  const keys: KeyDef[] = [];
  let y = 0;
  let idx = 0;

  for (let r = 0; r < RAW_ROWS.length; r++) {
    const row = RAW_ROWS[r];
    let x = 0;
    for (const k of row.keys) {
      keys.push({
        ...k,
        row: r,
        x,
        y,
        h: row.h,
        atlasIndex: idx++,
      });
      x += k.w;
    }
    y += row.h;
  }

  // Row 5: Bottom modifier row + Spacebar + inverted-T Arrow cluster
  const row5Y = y;
  const row5Keys: Array<Omit<KeyDef, 'row' | 'y' | 'atlasIndex'>> = [
    { id: 'fn', x: 0, w: 1.0, h: 0.98, fnLabel: 'fn', align: 'bottomLeft' },
    { id: 'ctrl', x: 1.0, w: 1.0, h: 0.98, primary: 'ctrl', align: 'bottomLeft' },
    { id: 'lopt', x: 2.0, w: 1.0, h: 0.98, primary: 'option', shift: 'alt', align: 'bottomLeft' },
    { id: 'lcmd', x: 3.0, w: 1.25, h: 0.98, fnIcon: 'cmd', align: 'center' },
    { id: 'space', x: 4.25, w: 5.0, h: 0.98, primary: '', align: 'center' },
    { id: 'renter', x: 9.25, w: 1.0, h: 0.98, primary: 'enter', align: 'bottomLeft' },
    { id: 'ropt', x: 10.25, w: 1.0, h: 0.98, primary: 'option', shift: 'alt', align: 'bottomLeft' },
    // Inverted-T arrows (half-height stacked for up/down)
    { id: 'left', x: 11.25, w: 1.0, h: 0.49, fnLabel: 'home', fnIcon: 'arrowLeft', align: 'center' },
    { id: 'up', x: 12.25, w: 1.0, h: 0.49, fnLabel: 'pg up', fnIcon: 'arrowUp', align: 'center' },
    { id: 'down', x: 12.25, w: 1.0, h: 0.49, fnLabel: 'pg dn', fnIcon: 'arrowDown', align: 'center' },
    { id: 'right', x: 13.25, w: 1.0, h: 0.49, fnLabel: 'end', fnIcon: 'arrowRight', align: 'center' },
  ];

  for (const k of row5Keys) {
    const isBottomArrow = k.id === 'left' || k.id === 'down' || k.id === 'right';
    keys.push({
      ...k,
      row: 5,
      y: isBottomArrow ? row5Y + 0.49 : row5Y,
      atlasIndex: idx++,
    });
  }

  return keys;
}
