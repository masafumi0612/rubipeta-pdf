import type { Page } from '@playwright/test';

import { expect, openFromFile, test } from './fixtures';

/** 自分で書いた縦書きの物語 */
const VERTICAL_STORY = 'vertical-story.pdf';

/**
 * ヘッドレスには声がないので、声と読み上げを差しかえ、渡された文を書き留める。
 * @param page 画面
 * @param hasVoice 端末の中の日本語の声があることにするなら true
 */
async function stubSpeech(page: Page, hasVoice: boolean): Promise<void> {
  await page.addInitScript((hasVoice) => {
    const spoken: string[] = [];
    const voice = { lang: 'ja-JP', localService: true, default: true };
    Object.assign(window, { rubipetaSpoken: spoken });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class extends EventTarget {
        constructor(readonly text: string) {
          super();
        }
      },
    });
    Object.defineProperty(window, 'speechSynthesis', {
      value: Object.assign(new EventTarget(), {
        getVoices: () => (hasVoice ? [voice] : [{ ...voice, localService: false }]),
        speak: (utterance: { text: string }) => spoken.push(utterance.text),
        cancel: () => spoken.push('(cancel)'),
      }),
    });
  }, hasVoice);
}

const spokenTexts = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { rubipetaSpoken: string[] }).rubipetaSpoken);

test('縦書きの PDF で読み上げて止めたとき、読みを声に渡し、縦に光らせ、止めると消える', async ({
  page,
  extensionId,
}) => {
  await stubSpeech(page, true);
  await openFromFile(page, extensionId, VERTICAL_STORY);
  await expect(page.locator('.ruby-layer').first()).toBeAttached();

  await page.getByRole('button', { name: '読み上げる' }).click();

  const box = page.locator('.read-aloud-layer > div').first();
  await expect(box).toBeVisible();
  await expect.poll(async () => (await spokenTexts(page)).length).toBe(1);
  expect((await spokenTexts(page))[0]).not.toMatch(/\p{Script=Han}/u);
  await page.getByRole('button', { name: '読み上げを止める' }).click();
  await expect(page.locator('.read-aloud-layer')).toHaveCount(0);
  expect((await spokenTexts(page)).at(-1)).toBe('(cancel)');
});

test('端末の中に日本語の声がないとき、そのことを案内して読み上げない', async ({
  page,
  extensionId,
}) => {
  await stubSpeech(page, false);
  await openFromFile(page, extensionId, VERTICAL_STORY);

  await page.getByRole('button', { name: '読み上げる' }).click();

  await expect(page.locator('#no-voice-text')).toBeVisible();
  expect(await spokenTexts(page)).toEqual(['(cancel)']);
});
