import { Suspense, useEffect, useLayoutEffect } from "react"
import { BrowserRouter,Routes,Route,Navigate } from "react-router-dom"
import Home from "./pages/Home"
import About from "./pages/About"
import HowWeScore from "./pages/HowWeScore"
import Policy from './pages/Policy'
import Subject from './pages/Subject'
const Signin = lazyPage(() => import("./pages/Signin"))
const PasswordRecovery = lazyPage(() => import('./pages/PasswordRecovery'))
const Signup = lazyPage(() => import("./pages/Signup"))
const Dashboard = lazyPage(() => import("./pages/Dashboard"))
const Settings = lazyPage(() => import('./pages/Settings'))
import Header from "./components/Navbar"
import SiteProvider from './components/SiteProvider'
import PreferencesProvider from './components/PreferencesProvider'
import { Toaster } from "react-hot-toast"
import Trending from './components/Trending'
import Footer from "./components/Footer"
import PrivateRoute from "./components/PrivateRoute"
import AdminPrivateRoute from "./components/AdminPrivateRoute"
const CreatePost = lazyPage(() => import("./pages/CreatePost"))
const UpdatePost = lazyPage(() => import("./pages/UpdatePost"))
const Preview = lazyPage(() => import("./pages/Preview"))
import PostPage from "./pages/PostPage"
import ScrollTop from "./components/Scrolltotop"
import Search from "./pages/Search"
import Listing from "./pages/Listing"
import { formats } from "./lib/formats"
import { formatPath } from "./lib/listings"
import Loading from './components/Loading'
import PageBoundary from './components/PageBoundary'
import { lazyPage } from './lib/lazyPage'
import ErrorPage from "./components/ErrorPage"
import RouteBlock from "./components/RouteBlock"


import { useDispatch, useSelector } from 'react-redux';
import { updateSuccess, signOutSuccess } from './redux/user/userSlice';

function App() {
  useLayoutEffect(() => { document.documentElement.removeAttribute('data-starting'); }, []);
  const dispatch = useDispatch();
  const id = useSelector(state => state.user.currentUser?._id);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const res = await fetch('/api/user/me', {signal:controller.signal});
        if (!controller.signal.aborted && [401,404].includes(res.status)) dispatch(signOutSuccess());
        else if (res.ok) {
          const account = await res.json();
          if (!controller.signal.aborted && account._id === id) dispatch(updateSuccess(account));
        }
      } catch { /* Preserve the current screen during temporary connection failures. */ }
    }
    refresh();
    window.addEventListener('focus',refresh);
    return () => { controller.abort(); window.removeEventListener('focus',refresh); };
  },[id,dispatch]);

  return (
    <SiteProvider>
    <PreferencesProvider>
    <BrowserRouter>
      <ScrollTop />
    <Header />
    <Trending />
    <PageBoundary>
    <Suspense fallback={<main id="main-content" tabIndex={-1} className="utility-page"><Loading label="Loading page" /></main>}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<About />} />
      <Route path="/privacy" element={<Policy key="privacy" page="privacy" />} />
      <Route path="/terms" element={<Policy key="terms" page="terms" />} />
      <Route path="/subjects/:subject" element={<Subject />} />
      <Route path="/how-we-score" element={<HowWeScore />} />
      <Route element={<RouteBlock />}>
      <Route path="/sign-in" element={<Signin />} />
      <Route path="/reset-password" element={<PasswordRecovery />} />
      <Route path="/sign-up" element={<Signup />} />
      </Route>
      <Route path="/search" element={<Search />} />
      {formats.map(format => <Route key={format} path={formatPath(format)} element={<Listing kind="format" format={format} />} />)}
      <Route path="/topics/:topic" element={<Listing kind="topic" />} />
      <Route path="/authors/:author" element={<Listing kind="author" />} />

      <Route element={<PrivateRoute />}>
      <Route path="/dashboard" element={<Dashboard />} />
      </Route>
      <Route element={<AdminPrivateRoute />}>
      <Route path="/create-post" element={<CreatePost />} />
      <Route path="/update-post/:postId" element={<UpdatePost />} />
      <Route path="/preview/:postId" element={<Preview />} />

      </Route>
      <Route path="/projects" element={<Navigate to="/" replace />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/posts/:postSlug" element={<PostPage />} />
      <Route path="*" element={<ErrorPage />} />
    </Routes>
    </Suspense>
    </PageBoundary>
    <Footer />
    </BrowserRouter>
    <Toaster toastOptions={{ style: { background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--rule)" } }} />

    </PreferencesProvider>
    </SiteProvider>
  )
}

export default App
