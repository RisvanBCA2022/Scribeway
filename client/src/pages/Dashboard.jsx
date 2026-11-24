import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Sidebar from '@/components/DashBoardSidebar';
import Profile from '@/components/DashBoardProfile';
import Analytics from '@/components/DashboardAnalytics';
import Comments from '@/components/DashboardComments';
import Posts from '@/components/DashboardPosts';
import Users from '@/components/Dashboardusers';
import ReadershipReport from "@/components/ReadershipReport";
const views = { readership:ReadershipReport, posts: Posts, dashboard: Analytics, comments: Comments, users: Users, profile: Profile };
const titles = { readership:'Your readership', posts:'Articles', dashboard:'Publication overview', comments:'Comment moderation',users:'Registered users',profile:'Account settings' };
export default function Dashboard() {
 const [params]=useSearchParams();
 const owner=useSelector(state=>state.user.currentUser?.isAdmin);
 const creator=useSelector(state=>state.user.currentUser?.role==='creator');
 const requested=params.get('tab') || (owner || creator?'posts':'profile');
 const tab=(owner || (creator && ['posts','readership'].includes(requested))) && Object.hasOwn(views,requested) ? requested : 'profile';
 const View=views[tab];
 return <main id="main-content" tabIndex={-1} className="utility-page workspace"><p className="reader-section">{owner?'Publisher workspace':'Your account'}</p><h1>{titles[tab]}</h1><Sidebar creator={creator} owner={owner} tab={tab}/><View/></main>;
}