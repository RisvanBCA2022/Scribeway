import { useSelector } from "react-redux"
import { Outlet,Navigate,useLocation } from "react-router-dom"
import { articleReturn } from "@/lib/signInReturn"

const RouteBlock = () => {
    const {currentUser}=useSelector((state)=>state.user)
    const { state } = useLocation()
  // Signing in shows this before the form can navigate, so it leads back to the same place.
  return currentUser?  <Navigate to={articleReturn(state)} replace /> :<Outlet />
}

export default RouteBlock
