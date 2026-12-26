export const sections = ['technology', 'gaming', 'ai', 'development', 'culture'];
const developmentTopics = ['javascript', 'reactjs', 'nextjs', 'nodejs', 'mongodb'];
export const topics = [...sections, ...developmentTopics, 'uncategorized'];
export function editorialSection(topic) {
  return developmentTopics.includes(topic) ? 'development' : topic;
}
export function sectionCategories(section) {
  return section === 'development' ? [section, ...developmentTopics] : [section];
}
const names = new Map(Object.entries({
  ai: 'AI', javascript: 'JavaScript', reactjs: 'React.js', nextjs: 'Next.js', nodejs: 'Node.js', mongodb: 'MongoDB'
}));
export const topicName = value => names.get(value) || (value || 'Uncategorized').replace(/^./, c => c.toUpperCase());
