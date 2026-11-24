import { Link } from 'react-router-dom';
export default function ErrorPage() {
  return <main id="main-content" tabIndex={-1} className="utility-page"><p className="reader-section">404</p><h1>Page unavailable</h1><p>This address doesn’t lead to a page on Scribeway.</p><Link className="story-link" to="/">Browse stories</Link></main>;
}