export function articleReturn(state) {
  return typeof state?.returnTo === 'string' && /^\/posts\/[^/?#\\]+(?:#discussion)?$/.test(state.returnTo) ? state.returnTo : '/';
}
