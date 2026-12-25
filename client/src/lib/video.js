function startSeconds(value) {
  const [, hours, minutes, seconds] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value || '') || [];
  return Number(hours || 0) * 3600 + Number(minutes || 0) * 60 + Number(seconds || 0);
}

// Describes a video address, or returns null for anything else.
export function videoFrom(value) {
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m)\./, '');
  const [first, second] = url.pathname.split('/').filter(Boolean);
  if (['youtube.com','youtu.be','youtube-nocookie.com'].includes(host)) {
    const id = host === 'youtu.be' ? first : first === 'watch' ? url.searchParams.get('v')
      : ['embed','shorts','live','v'].includes(first) ? second : '';
    if (!/^[\w-]{11}$/.test(id || '')) return null;
    const start = startSeconds(url.searchParams.get('t') || url.searchParams.get('start'));
    return { name:'YouTube', tall:first === 'shorts', page:url.href, poster:'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      embed:'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1' + (start ? '&start=' + start : '') };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const [id, key] = host === 'vimeo.com' ? [first, second] : [first === 'video' && second, url.searchParams.get('h')];
    if (!/^\d+$/.test(id || '')) return null;
    return { name:'Vimeo', page:url.href, embed:'https://player.vimeo.com/video/' + id + '?autoplay=1&dnt=1' + (/^\w+$/.test(key || '') ? '&h=' + key : '') };
  }
  if (url.protocol === 'https:' && /\.(mp4|webm)$/i.test(url.pathname)) return { name:'video file', page:url.href, file:url.href };
  return null;
}
