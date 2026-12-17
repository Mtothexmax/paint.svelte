// i18n entry point (Paraglide JS, see I18N.md). The texts are in
// messages/<locale>.json and compile to typed functions: `m.save()`,
// `m.point({ n })`. The choice is kept in localStorage; without one the
// browser's language counts, else English. Changing the language reloads the
// page, so texts read once (menus, effect names) change too.
import { getLocale, locales, overwriteGetLocale, setLocale, type Locale } from './paraglide/runtime';

export { m } from './paraglide/messages';
export { getLocale, locales, type Locale };

/** Each language in its own language (for the picker). */
export const LANGUAGE_NAMES: Record<Locale, string> = { en: 'English', de: 'Deutsch' };

/** For workers, which have no localStorage: the page tells them its language. */
export const useLocale = (locale: Locale): void => overwriteGetLocale(() => locale);

export function changeLanguage(locale: Locale): void {
	if (locale !== getLocale()) void setLocale(locale);
}
