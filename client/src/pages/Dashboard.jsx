import SiteSettings from '@/components/SiteSettings';
import ActivityLog from '@/components/ActivityLog';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Sidebar from '@/components/DashBoardSidebar';
import Profile from '@/components/DashBoardProfile';
import Analytics from '@/components/DashboardAnalytics';
import Comments from '@/components/DashboardComments';
import Posts from '@/components/DashboardPosts';
import Users from '@/components/Dashboardusers';
import ReadershipReport from "@/components/ReadershipReport";
import ReadingList from '@/components/ReadingList';
const views = { site:SiteSettings, activity:ActivityLog, saved:ReadingList, readership:ReadershipReport, posts: Posts, dashboard: Analytics, comments: Comments, users: Users, profile: Profile };
const titles = { site:'Site settings', activity:'Publication activity', saved:'Reading list', readership:'Readership', posts:'Articles', dashboard:'Publication overview', comments:'Comment moderation',users:'Registered users',profile:'Account settings' };
export default function Dashboard() {
 const [params]=useSearchParams();
 const owner=useSelector(state=>state.user.currentUser?.isAdmin);
 const creator=useSelector(state=>state.user.currentUser?.role==='creator');
 const requested=params.get('tab') || (owner || creator?'posts':'profile');
 const tab=(requested==='saved' || owner || (creator && ['posts','readership'].includes(requested))) && Object.hasOwn(views,requested) ? requested : 'profile';
 const View=views[tab];
 return <main id="main-content" tabIndex={-1} className="utility-page workspace">
  <Sidebar creator={creator} owner={owner} tab={tab}/>
  <div className="workspace-body"><h1>{titles[tab]}</h1><View/></div>
 </main>;
}