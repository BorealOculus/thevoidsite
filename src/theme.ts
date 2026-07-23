/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CSSProperties } from 'react';

// Single source of truth for site imagery and background colors.
// Change an image path or color here and it updates everywhere it's used.

export const theme = {
  images: {
    // The image shown inside each portrait frame. Each canvas is independent.
    canvasImageLeft: '/staticimg.png',
    canvasImageRight: '/staticimg.png',
    canvasImageBottom: '/staticimg.png',
    // The ornate frame graphic overlaid on top of each canvas image.
    frame: '/frame.png',
    // Optional full-page background images. Leave as '' to fall back to the
    // solid pageBackground color below.
    mainBackground: '/Arkaplan.jpg',
    loginBackground: '/horror.png',
  },
  colors: {
    pageBackground: '#0a0a0c',
    panelBackground: '#0d0d0f',
  },
  audio: {
    // Ambient background music. Drop your file at public/music.mp3, or point
    // this at a different path/filename.
    music: '/Undertale OST - But nobody came.mp3',
    // Playback volume, from 0 (silent) to 1 (full volume).
    volume: 0.5,
  },
};

// Builds the inline style for a full-page background. Falls back to the
// solid pageBackground color when no image path is provided.
export function pageBackgroundStyle(imagePath: string): CSSProperties {
  return {
    backgroundColor: theme.colors.pageBackground,
    ...(imagePath && {
      backgroundImage: `url(${imagePath})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    }),
  };
}
