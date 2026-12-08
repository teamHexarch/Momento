import type { ComponentType } from 'react';
import { t } from '@/i18n';
import { AlbumArt, CodeArt, MapArt } from './StepArt';

export type Step = { Art: ComponentType<{ live: boolean }>; title: string; text: string };

/** How Momento works, in three steps (the website's How it works, shortened). Call while rendering, so it's in the current language */
export function steps(): Step[] {
  return [
    { Art: MapArt, title: t('Create the event'), text: t('Name it, pick the date, and choose where the photos are saved. Add a venue check if only the people there should join.') },
    { Art: CodeArt, title: t('Guests scan and join'), text: t('Momento makes a QR code and a seven-character code. Print it, show it on a screen, or send the link.') },
    { Art: AlbumArt, title: t('It all lands in one album'), text: t('Full quality, grouped by camera and phone, kept in Momento’s private cloud. Yours to download, print or relive.') },
  ];
}
