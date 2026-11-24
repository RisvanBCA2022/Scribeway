import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route } from 'react-router-dom';
import Preview from './Preview';

createRoot(document.getElementById('root')).render(<HashRouter><Routes>{['/', '/:direction', '/:direction/:slug'].map(path => <Route key={path} path={path} element={<Preview/>}/>)}</Routes></HashRouter>);
