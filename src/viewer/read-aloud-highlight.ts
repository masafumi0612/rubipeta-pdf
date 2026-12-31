// 読み上げている所を、紙面に重ねた長方形で光らせる。層の作り方はルビの層（ruby-layer.ts）と同じ。
import type { PageViewport } from 'pdfjs-dist';
import { setLayerDimensions } from 'pdfjs-dist';

import { lineRects, type ReadAloudChunk } from './read-aloud-text';
import type { PageFrame } from './ruby-layout';

/** 光らせる層の class */
const LAYER_CLASS = 'read-aloud-layer';

/** 光らせるページ */
export interface HighlightPage {
  readonly div: HTMLDivElement;
  readonly viewport: PageViewport;
  /** 表示の向きの座標でのページの箱 */
  readonly frame: PageFrame;
  /** ページの回転（/Rotate） */
  readonly rotate: number;
}

/**
 * 読み上げている所を光らせる。前の光は消す。
 * @param page 光らせるページ。undefined なら消すだけ
 * @param chunk 読んでいる分
 * @param isVertical 縦書きなら true
 */
export function showHighlight(
  page: HighlightPage | undefined,
  chunk: ReadAloudChunk | undefined,
  isVertical: boolean,
): void {
  for (const old of document.querySelectorAll(`.${LAYER_CLASS}`)) old.remove();
  if (page === undefined || chunk === undefined) return;
  const { frame, viewport, rotate } = page;
  const layer = document.createElement('div');
  layer.className = LAYER_CLASS;
  layer.setAttribute('aria-hidden', 'true');
  const scaled = (length: number): string =>
    `calc(var(--total-scale-factor) * ${length.toFixed(2)}px)`;
  layer.append(
    ...lineRects(chunk.glyphs, isVertical).map((rect) => {
      const box = document.createElement('div');
      box.style.left = scaled(rect.x1 - frame.pageX);
      box.style.top = scaled(frame.pageY + frame.pageHeight - rect.y2);
      box.style.width = scaled(rect.x2 - rect.x1);
      box.style.height = scaled(rect.y2 - rect.y1);
      return box;
    }),
  );
  (page.div.querySelector('.canvasWrapper') ?? page.div).append(layer);
  setLayerDimensions(layer, viewport);
  // /Rotate のあるページは、層の中が表示の向きの座標なので、回すのは利用者が回した分だけ（ruby-layer.ts）
  if (rotate % 360 !== 0) {
    layer.dataset.mainRotation = String((viewport.rotation - rotate + 360) % 360);
    if (rotate % 180 !== 0) {
      const { width, height } = layer.style;
      layer.style.width = height;
      layer.style.height = width;
    }
  }
  layer.firstElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
