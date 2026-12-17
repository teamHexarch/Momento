import { I18nManager } from 'react-native';
import { flowOffset } from './direction';

/** Right to left (Arabic, Urdu): the layout is mirrored (see direction.ts) */
export const isRTL = I18nManager.isRTL;

/**
 * The style key that puts a view a number of points from the screen's left edge, for places measured on the screen
 * (measureInWindow). Right to left, Android reads `left` as the start, which is the right, so it's `right` there.
 */
export const SCREEN_LEFT: 'left' | 'right' = isRTL && I18nManager.getConstants().doLeftAndRightSwapInRTL ? 'right' : 'left';
export const SCREEN_RIGHT: 'left' | 'right' = SCREEN_LEFT === 'left' ? 'right' : 'left';

/** Which page a horizontal pager of `page`-wide pages shows, from its scroll event, in either direction */
export function pageOf(e: { nativeEvent: { contentOffset: { x: number }; contentSize: { width: number }; layoutMeasurement: { width: number } } }, page: number) {
  const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
  return Math.round(flowOffset(contentOffset.x, contentSize.width, layoutMeasurement.width, isRTL) / page);
}
