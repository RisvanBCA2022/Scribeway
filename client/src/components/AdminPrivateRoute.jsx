import { useSelector } from "react-redux"
import { Outlet,Navigate } from "react-router-dom"

const AdminPrivateRoute = () => {
    const {currentUser}=useSelector((state)=>state.user)
  return !currentUser ? <Navigate replace to="/sign-in" /> : (currentUser.isAdmin || currentUser.role === 'creator') ? <Outlet /> : <main id="main-content" tabIndex={-1} className="utility-page"><h1>Publisher access required</h1><a className="story-link" href="/dashboard">Back to your account</a></main>
}

export default AdminPrivateRoute
