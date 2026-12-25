export async function readingRequest(path = '', options = {}) {
  const response = await fetch('/api/user/reading-list' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Reading list unavailable.');
  return data;
}
