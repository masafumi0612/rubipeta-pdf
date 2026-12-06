// 読みを調べるときに、かたまりの文を区切る所を探す。
// 記入欄の「令和□□年□□月」（□は何も書いていないすきま）のように、同じ行の中で字の間が大きく空いている所は、
// PDF に空白の字がなくても別の言葉なので、そこで区切って調べる（つなげると「令和年」が「令／和年（かずとし）」になる）。
// 「氏□名」のように1字ずつ離して書いた言葉は区切らないよう、すきまの片側に詰まった字が続くときだけ区切る。
import { centerX } from './rect';
import type { Direction, Glyph, TextBlock } from './types';

/** 区切る、字の間の大きなすきまの下限（字） */
const WIDE_GAP_EM = 0.8;
/** 詰まって続いていると見なす、字の間のすきまの上限（字） */
const TIGHT_GAP_EM = 0.3;
/** 同じ行（縦書きなら列）と見なす、字の並ぶ向きと直角のずれの上限（字） */
const SAME_LINE_EM = 0.5;

/**
 * 隣り合う2字の間のすきま（字の大きさの何倍か）。同じ行で前から後ろへ続いていなければ undefined。
 * @param prev 前の字
 * @param next 後ろの字
 * @param direction 字の並ぶ向き
 * @returns すきま（字）。行が変わったときなどは undefined
 */
function gapEm(prev: Glyph, next: Glyph, direction: Direction): number | undefined {
  const size = Math.max(prev.size, next.size);
  if (size <= 0) return undefined;
  const isVertical = direction === 'vertical';
  const offset = isVertical
    ? Math.abs(centerX(prev.rect) - centerX(next.rect))
    : Math.abs(prev.rect.y1 - next.rect.y1);
  // 縦書きは上から下へ（y は上向き）、横書きは左から右へ並ぶ
  const gap = isVertical ? prev.rect.y1 - next.rect.y2 : next.rect.x1 - prev.rect.x2;
  if (offset > size * SAME_LINE_EM || gap < -size * TIGHT_GAP_EM) return undefined;
  return gap / size;
}

/**
 * かたまりの文を、読みを調べるときに区切る位置を出す。
 * 同じ行で字の間が大きく空いていて、そのすきまの前か後ろに詰まった字が続く所で区切る。
 * @param block かたまり
 * @returns 区切る位置（text の UTF-16 の番号。そこから後ろを別に調べる）。小さい順
 */
export function analysisCuts(block: TextBlock): number[] {
  const { glyphs, direction } = block;
  const gaps = glyphs.slice(0, -1).map((prev, index) => {
    const next = glyphs[index + 1];
    return next === undefined ? undefined : gapEm(prev, next, direction);
  });
  const isTight = (index: number): boolean => {
    const gap = gaps[index];
    return gap !== undefined && gap < TIGHT_GAP_EM;
  };
  const cuts: number[] = [];
  let position = glyphs[0]?.ch.length ?? 0;
  for (const [index, gap] of gaps.entries()) {
    // gaps[index] は glyphs[index] と glyphs[index + 1] の間
    if (gap !== undefined && gap >= WIDE_GAP_EM && (isTight(index - 1) || isTight(index + 1))) {
      cuts.push(position);
    }
    position += glyphs[index + 1]?.ch.length ?? 0;
  }
  return cuts;
}
