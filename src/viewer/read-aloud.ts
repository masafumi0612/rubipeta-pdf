// いまのページを、端末の中の声で読み上げ、読んでいる所を光らせる（試作）。
// 声はブラウザーの speechSynthesis を使う。拡張の権限はいらない。
import { createLogger } from '@/log';
import type { ReadingResult } from '@/messaging/messages';
import type { TextBlock } from '@/pdf/types';
import type { UserDictionary } from '@/text/types';

import { pickLocalJapaneseVoice, type ReadAloudChunk, toReadAloudChunks } from './read-aloud-text';
import { readBlocks, type ReadTexts } from './read-blocks';

/** 声の一覧が後から届くのを待つ時間の上限（ミリ秒） */
const VOICES_TIMEOUT_MS = 2000;

/** 読み上げの作り方 */
export interface ReadAloudOptions {
  /**
   * いまのページのかたまりを引く（まだ読んでいなければ読む）
   * @returns 読む順のかたまりと、ページ番号
   */
  readonly loadPage: () => Promise<{ pageNumber: number; blocks: readonly TextBlock[] }>;
  /** 読みを問い合わせる */
  readonly readTexts: ReadTexts;
  /** 直した読みを読む */
  readonly loadDictionary: () => Promise<UserDictionary>;
  /**
   * 読んでいる所を光らせる
   * @param pageNumber ページ番号
   * @param chunk 読んでいる分。undefined なら消す
   * @param isVertical 縦書きなら true
   */
  readonly highlight: (
    pageNumber: number,
    chunk: ReadAloudChunk | undefined,
    isVertical: boolean,
  ) => void;
  /**
   * 読み上げ中かが変わった
   * @param isReading 読み上げ中なら true
   */
  readonly onStateChange: (isReading: boolean) => void;
  /** 端末の中の日本語の声がない */
  readonly onNoVoice: () => void;
}

/** 読み上げ */
export interface ReadAloud {
  /** 読み上げ中なら止め、そうでなければいまのページを読み始める */
  toggle(): Promise<void>;
  /** 止める（読み上げていなくてもよい） */
  stop(): void;
}

const log = createLogger('viewer');

/**
 * 声の一覧を引く。Chrome は一覧を後から用意するので、空なら届くのを待つ。
 * @returns 声の一覧
 */
async function loadVoices(): Promise<readonly SpeechSynthesisVoice[]> {
  const voices = speechSynthesis.getVoices();
  if (voices.length > 0) return voices;
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(speechSynthesis.getVoices());
    };
    const timer = setTimeout(done, VOICES_TIMEOUT_MS);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

/**
 * 読み上げを作る。
 * @param options 作り方
 * @returns 読み上げ
 */
export function createReadAloud(options: ReadAloudOptions): ReadAloud {
  // 止めるたびに増やし、前の回の知らせを捨てる
  let session = 0;
  let isReading = false;
  let pageNumber = 0;
  // 読み終わりの知らせが来る前に捨てられないよう、持っておく
  let current: SpeechSynthesisUtterance | undefined;

  const setReading = (next: boolean): void => {
    isReading = next;
    options.onStateChange(next);
  };

  const stop = (): void => {
    session += 1;
    if (!isReading) return;
    current = undefined;
    speechSynthesis.cancel();
    options.highlight(pageNumber, undefined, false);
    setReading(false);
  };

  const speak = (
    chunks: readonly ReadAloudChunk[],
    index: number,
    voice: SpeechSynthesisVoice,
    isVertical: (chunk: ReadAloudChunk) => boolean,
    mine: number,
  ): void => {
    const chunk = chunks[index];
    if (mine !== session) return;
    if (chunk === undefined) {
      stop();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunk.spoken);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.addEventListener('end', () => {
      speak(chunks, index + 1, voice, isVertical, mine);
    });
    utterance.addEventListener('error', (event) => {
      if (mine !== session) return;
      log.error('読み上げに失敗しました', event.error);
      stop();
    });
    current = utterance;
    options.highlight(pageNumber, chunk, isVertical(chunk));
    speechSynthesis.speak(current);
  };

  const start = async (): Promise<void> => {
    const mine = ++session;
    setReading(true);
    const voice = pickLocalJapaneseVoice(await loadVoices());
    if (mine !== session) return;
    if (voice === undefined) {
      stop();
      options.onNoVoice();
      return;
    }
    const [page, dictionary] = await Promise.all([options.loadPage(), options.loadDictionary()]);
    // ルビの量に関係なく、すべての漢字を読みに置きかえる
    const readings: ReadingResult = await readBlocks(
      page.blocks,
      options.readTexts,
      'all',
      dictionary,
    );
    if (mine !== session) return;
    if (!readings.ok) {
      log.error('読みを出せなかったので、読み上げません', readings.error);
      stop();
      return;
    }
    pageNumber = page.pageNumber;
    const verticalGlyphs = new Set(
      page.blocks
        .filter((block) => block.direction === 'vertical')
        .flatMap((block) => block.glyphs),
    );
    speak(
      toReadAloudChunks(page.blocks, readings.value),
      0,
      voice,
      (chunk) => chunk.glyphs.some((glyph) => verticalGlyphs.has(glyph)),
      mine,
    );
  };

  return {
    async toggle() {
      if (isReading) {
        stop();
        return;
      }
      try {
        await start();
      } catch (error) {
        stop();
        throw error;
      }
    },
    stop,
  };
}
