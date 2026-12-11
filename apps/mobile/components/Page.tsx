import { useContext } from 'react';
import { useTheme } from '@/lib/theme';
import { PageContext, pageOf, type Page } from '@/lib/tone';

export const PageProvider = PageContext.Provider;

/** The page a surface sits on: its colour (for cut corners) and the hairline that suits it. Cream if there is no page around. */
export function usePage(): Page {
  const page = useContext(PageContext);
  const { c, dark } = useTheme();
  return page ?? pageOf(c, dark, 'cream');
}
