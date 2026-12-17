import { ChromeGlassAPI } from '../shared/types';

declare global {
  interface Window {
    chromeGlass: ChromeGlassAPI;
  }
}
