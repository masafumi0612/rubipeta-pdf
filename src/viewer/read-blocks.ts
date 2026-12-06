// かたまりの文を、字の間の大きなすきまで区切ってから読みを問い合わせ、ルビの位置をかたまりの文の位置に戻す
import type { ReadingResult } from '@/messaging/messages';
import { analysisCuts } from '@/pdf/analysis-cuts';
import type { TextBlock } from '@/pdf/types';
import type { RubySpan } from '@/text/annotate';
import type { Level, UserDictionary } from '@/text/types';

/** 読みを問い合わせる関数（文ごとのルビを付ける所を返す） */
export type ReadTexts = (
  texts: readonly string[],
  level: Level,
  userDictionary: UserDictionary,
) => Promise<ReadingResult>;

/** 区切った1つ分の文と、それがどのかたまりの何字目からか */
interface Segment {
  readonly text: string;
  readonly blockIndex: number;
  readonly offset: number;
}

/**
 * かたまりの文を、区切る位置で分ける。
 * @param blocks かたまり
 * @returns 区切った文（かたまりの順、かたまりの中では頭から）
 */
function toSegments(blocks: readonly TextBlock[]): Segment[] {
  return blocks.flatMap((block, blockIndex) => {
    const bounds = [0, ...analysisCuts(block), block.text.length];
    return bounds.slice(1).map((end, index) => {
      const offset = bounds[index] ?? 0;
      return { text: block.text.slice(offset, end), blockIndex, offset };
    });
  });
}

/**
 * かたまりの読みを問い合わせる。字の間が大きく空いた所は区切って別に調べ、
 * 返ってきたルビの位置は、かたまりの文の位置に戻す。
 * @param blocks かたまり
 * @param readTexts 読みを問い合わせる関数
 * @param level 段階
 * @param userDictionary 直した読み
 * @returns かたまりごとのルビを付ける所
 */
export async function readBlocks(
  blocks: readonly TextBlock[],
  readTexts: ReadTexts,
  level: Level,
  userDictionary: UserDictionary,
): Promise<ReadingResult> {
  const segments = toSegments(blocks);
  const result = await readTexts(
    segments.map((segment) => segment.text),
    level,
    userDictionary,
  );
  if (!result.ok) return result;
  const spans: RubySpan[][] = blocks.map(() => []);
  for (const [index, segment] of segments.entries()) {
    const moved = (result.value[index] ?? []).map((span) => ({
      ...span,
      start: span.start + segment.offset,
      end: span.end + segment.offset,
    }));
    spans[segment.blockIndex]?.push(...moved);
  }
  return { ok: true, value: spans };
}
