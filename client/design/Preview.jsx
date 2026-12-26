import { useEffect, useRef, useState } from 'react';
import T from 'prop-types';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, Layers, Moon, Sun } from 'lucide-react';
import { directions, stories } from './stories';
import './preview.css';

const topics = ['Technology', 'Gaming', 'AI', 'Development', 'Culture'];
const date = value => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
const pathTo = (concept, story) => '/' + concept + (story ? '/' + story.slug : '');
function Cover({ story, priority = false }) {
  return <figure className={'cover cover-' + story.slug}><img src={story.image} alt={story.alt} loading={priority ? 'eager' : 'lazy'} /></figure>;
}
function Byline({ story }) {
  return <div className="byline"><span>By {story.author}</span><span aria-hidden="true">·</span><time dateTime={story.date}>{date(story.date)}</time></div>;
}
function ReviewBar({ concept, story }) {
  return <nav aria-label="Compare design concepts" className="review-bar"><div className="frame review-inner">
    <span className="review-label"><Layers size={14}/> Design previews</span>
    <div>{Object.entries(directions).map(([id, item]) => <Link key={id} aria-current={concept === id ? 'page' : undefined} to={pathTo(id, story)}>{item.name}</Link>)}</div>
  </div></nav>;
}
function Masthead({ concept, dark, toggle, activeTopic }) {
  return <header className="mast frame"><div className="mast-row">
    <Link to={pathTo(concept)} className="brand" aria-label="Scribeway homepage">Scribeway<span aria-hidden="true">.</span></Link>
    <button className="theme-toggle" onClick={toggle} aria-label={'Use ' + (dark ? 'light' : 'dark') + ' theme'}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
  </div><nav className="topics" aria-label="Browse sections">{['All stories', ...topics].map(topic =>
    <Link key={topic} className={topic === activeTopic ? 'selected' : ''} aria-current={topic === activeTopic ? 'page' : undefined} to={pathTo(concept) + (topic === 'All stories' ? '' : '?topic=' + encodeURIComponent(topic))}>{topic}</Link>)}</nav></header>;
}
function StoryCard({ concept, story, picture = true }) {
  return <article className="story-card"><Link to={pathTo(concept, story)}>
    {picture && <Cover story={story}/>}<div className="card-copy"><div className="eyebrow">{story.category}</div>
    <h3>{story.title}</h3><div className="card-meta">{story.author} <span aria-hidden="true">/</span> <time dateTime={story.date}>{date(story.date)}</time></div></div>
  </Link></article>;
}
function Lead({ concept, story }) {
  return <article className="lead">
    <div className="lead-art"><Link tabIndex={-1} aria-hidden="true" to={pathTo(concept, story)}><Cover story={story} priority/></Link></div>
    <div className="lead-copy"><p className="eyebrow"><i/> {story.category} <span>/</span> {concept === 'magazine' ? 'Field report' : 'Essay'}</p>
    <h1><Link to={pathTo(concept, story)}>{story.title}</Link></h1><p className="deck">{story.summary}</p>
    <Byline story={story}/><Link to={pathTo(concept, story)} className="read-link">Read the story <ArrowUpRight size={16}/></Link></div>
  </article>;
}
function Home({ concept, topic }) {
  const lead = stories.find(item => item.slug === directions[concept].lead);
  const rest = stories.filter(item => item !== lead);
  if (topic) return <main id="content" className="frame section-page"><p className="eyebrow">Section</p><h1>{topic}</h1>
    <div className="cards">{stories.filter(s => s.category === topic).map(story => <StoryCard key={story.slug} {...{ story, concept }}/>)}</div></main>;
  const rail = concept === 'magazine';
  return <main id="content" className="frame"><div className="front">
    <Lead concept={concept} story={lead}/>
    {rail && <aside className="rail"><h2>On the radar <ArrowDownRight size={20}/></h2>{rest.slice(0,2).map(story => <StoryCard key={story.slug} {...{story, concept}}/>)}</aside>}
  </div><section className="latest"><div className="section-heading"><h2>{directions[concept].section}</h2><ArrowDownRight size={24}/></div>
    <div className="cards">{(rail ? rest.slice(2) : rest).map(story => <StoryCard key={story.slug} {...{story, concept}}/>)}</div>
    </section></main>;
}
function Reader({ concept, story }) {
  const [showComments, setShowComments] = useState(false);
  return <main id="content" className="frame reader"><div className="article-back"><Link to={pathTo(concept)}><ArrowLeft size={15}/> All stories</Link></div>
    <article><header className="reader-head"><div className="reader-title"><p className="eyebrow"><i/>{story.category}</p>
      <h1>{story.title}</h1><p className="deck">{story.summary}</p><Byline story={story}/></div><Cover story={story} priority/></header>
    <div className="prose"><p className="intro">{story.intro}</p><h2>{story.heading}</h2><p>{story.body}</p>
    {story.code && <pre tabIndex={0} aria-label="JavaScript example"><code>{story.code}</code></pre>}
    <p>{story.close}</p><div className="endmark" aria-hidden="true">■</div>
    <section className="discussion"><button onClick={() => setShowComments(!showComments)} aria-expanded={showComments}>Comments <ChevronDown size={17}/></button>
      {showComments && <p>This sample article has no comments. Published articles use Scribeway’s existing discussion.</p>}</section>
    </div></article>
    <section className="latest"><div className="section-heading"><h2>Read next</h2><ArrowRight size={22}/></div><div className="cards">{stories.filter(item => item !== story).slice(0,3).map(item => <StoryCard key={item.slug} concept={concept} story={item}/>)}</div></section>
  </main>;
}
export default function Preview() {
  const { direction = 'editorial', slug } = useParams();
  const concept = Object.hasOwn(directions, direction) ? direction : 'editorial';
  const story = slug && stories.find(item => item.slug === slug);
  const [query] = useSearchParams();
  const topic = topics.find(item => item === query.get('topic'));
  const [modes, setModes] = useState({});
  const dark = modes[concept] ?? concept === 'magazine';
  const root = useRef(null);
  useEffect(() => {
    document.title = (story?.title ?? directions[concept].name) + ' | Scribeway previews';
    window.scrollTo(0,0);
    root.current?.focus({ preventScroll: true });
  }, [concept, story, topic]);
  return <div ref={root} tabIndex={-1} className={'preview '+concept} data-mode={dark ? 'dark' : 'light'}>
    <a className="skip" href="#content" onClick={event => {event.preventDefault();const target=document.getElementById('content');target.tabIndex=-1;target.focus();}}>Skip to content</a>
    <ReviewBar concept={concept} story={story}/><Masthead concept={concept} dark={dark} toggle={() => setModes({...modes,[concept]:!dark})} activeTopic={story?.category || topic || 'All stories'}/>
    {story ? <Reader key={story.slug} {...{concept,story}}/> : <Home {...{concept,topic}}/>}
    <footer className="frame foot"><Link to={pathTo(concept)} className="brand">Scribeway<span>.</span></Link><span>{directions[concept].name} · Design preview</span></footer>
  </div>;
}

const storyShape = T.shape({ slug:T.string, title:T.string, category:T.string, summary:T.string, author:T.string, date:T.string, image:T.string, alt:T.string, intro:T.string, heading:T.string, body:T.string, code:T.string, close:T.string });
Cover.propTypes = { story:storyShape, priority:T.bool };
Byline.propTypes = { story:storyShape };
ReviewBar.propTypes = { concept:T.string, story:storyShape };
Masthead.propTypes = { concept:T.string, dark:T.bool, toggle:T.func, activeTopic:T.string };
StoryCard.propTypes = { concept:T.string, story:storyShape, picture:T.bool };
Lead.propTypes = { concept:T.string, story:storyShape };
Home.propTypes = { concept:T.string, topic:T.string };
Reader.propTypes = { concept:T.string, story:storyShape };
