export const askPath = '/dashboard?tab=write';

export function articleReturn(state) {
  if (state?.returnTo === askPath) return askPath;
  return typeof state?.returnTo === 'string' && /^\/posts\/[^/?#\\]+(?:#discussion)?$/.test(state.returnTo) ? state.returnTo : '/';
}
