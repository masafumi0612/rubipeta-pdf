// 読み上げる文と、読んでいる所を光らせる長方形を作る。画面も音声も触らない。
import type { Glyph, Rect, TextBlock } from '@/pdf/types';
import type { RubySpan } from '@/text/annotate';

/** 1回で読み上げる分（1文か、句点のないかたまり） */
export interface ReadAloudChunk {
  /** 声に渡す文（漢字をルビの読みに置きかえたもの） */
  readonly spoken: string;
  /** 読んでいる字 */
  readonly glyphs: readonly Glyph[];
}

/** 本文のうち、読みに置きかえる所 */
interface Replacement {
  readonly start: number;
  readonly end: number;
  readonly reading: string;
}

/** 文の終わり。後ろの閉じかっこまでを同じ文にする */
const SENTENCE_END = /[。．！？!?][」』）)]*/gu;
/** 声に出すもののある文（記号だけの文は読まない） */
const HAS_SPEECH = /[\p{L}\p{N}]/u;

/**
 * かたまりの中の、読みに置きかえる所を挙げる。PDF にもとからあるルビは、付けたルビより先に使う。
 * @param block かたまり
 * @param spans すべての漢字にルビを付けるときの、ルビを付ける所
 * @returns 置きかえる所（頭から順。重ならない）
 */
function replacementsOf(block: TextBlock, spans: readonly RubySpan[]): Replacement[] {
  const { glyphIndexOfChar, text } = block;
  const charAt = (glyphIndex: number): number => {
    const index = glyphIndexOfChar.indexOf(glyphIndex);
    return index === -1 ? text.length : index;
  };
  const existing = block.rubies.map((ruby) => ({
    start: charAt(ruby.start),
    end: charAt(ruby.end),
    reading: ruby.reading,
  }));
  const added = spans
    .filter((span) => existing.every((r) => span.end <= r.start || span.start >= r.end))
    .map((span) => ({ start: span.start, end: span.end, reading: span.ruby }));
  return [...existing, ...added].toSorted((a, b) => a.start - b.start);
}

/**
 * かたまりの文を分ける位置（文の終わりの次）を出す。読みに置きかえる所の途中では分けない。
 * @param text かたまりの文
 * @param replacements 置きかえる所
 * @returns 分ける位置（最後は文の長さ）
 */
function sentenceEnds(text: string, replacements: readonly Replacement[]): number[] {
  const ends = Array.from(text.matchAll(SENTENCE_END), (m) => m.index + m[0].length).filter((end) =>
    replacements.every((r) => end <= r.start || end >= r.end),
  );
  return ends.at(-1) === text.length ? ends : [...ends, text.length];
}

/**
 * かたまりを、読み上げる分に分ける。
 * @param blocks 読む順のかたまり
 * @param spans かたまりごとの、すべての漢字にルビを付けるときのルビを付ける所
 * @returns 読む順の、読み上げる分
 */
export function toReadAloudChunks(
  blocks: readonly TextBlock[],
  spans: readonly (readonly RubySpan[])[],
): ReadAloudChunk[] {
  return blocks.flatMap((block, blockIndex) => {
    const replacements = replacementsOf(block, spans[blockIndex] ?? []);
    let start = 0;
    return sentenceEnds(block.text, replacements).flatMap((end) => {
      let spoken = '';
      let position = start;
      for (const r of replacements.filter((r) => r.start >= start && r.start < end)) {
        spoken += block.text.slice(position, r.start) + r.reading;
        position = r.end;
      }
      spoken += block.text.slice(position, end);
      const first = block.glyphIndexOfChar[start];
      const last = block.glyphIndexOfChar[end - 1];
      start = end;
      if (first === undefined || last === undefined || !HAS_SPEECH.test(spoken)) return [];
      return [{ spoken, glyphs: block.glyphs.slice(first, last + 1) }];
    });
  });
}

/**
 * 字の箱を、行ごとの長方形にまとめる（縦書きは1行が縦の帯になる）。
 * @param glyphs 読む順の字
 * @param isVertical 縦書きなら true
 * @returns 行ごとの長方形
 */
export function lineRects(glyphs: readonly Glyph[], isVertical: boolean): Rect[] {
  const rects: Rect[] = [];
  for (const { rect } of glyphs) {
    const last = rects.at(-1);
    // 字の中心が、前の帯の太さの中にあれば同じ行
    const center = isVertical ? (rect.x1 + rect.x2) / 2 : (rect.y1 + rect.y2) / 2;
    const isSameLine =
      last !== undefined &&
      (isVertical ? center > last.x1 && center < last.x2 : center > last.y1 && center < last.y2);
    if (isSameLine) {
      rects[rects.length - 1] = {
        x1: Math.min(last.x1, rect.x1),
        y1: Math.min(last.y1, rect.y1),
        x2: Math.max(last.x2, rect.x2),
        y2: Math.max(last.y2, rect.y2),
      };
    } else {
      rects.push(rect);
    }
  }
  return rects;
}

/**
 * 端末の中の日本語の声を選ぶ。外のサーバーで読み上げる声は、文が外へ送られるので使わない。
 * @param voices ブラウザーにある声
 * @returns 声。なければ undefined
 */
export function pickLocalJapaneseVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  const local = voices.filter((voice) => voice.localService && /^ja(?![a-z])/iu.test(voice.lang));
  return local.find((voice) => voice.default) ?? local[0];
}
