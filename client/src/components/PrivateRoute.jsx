import { useSelector } from "react-redux"
import { Outlet,Navigate,useLocation } from "react-router-dom"

const PrivateRoute = () => {
    const {currentUser}=useSelector((state)=>state.user)
    const { pathname, search } = useLocation()
  return currentUser? <Outlet /> : <Navigate to="/sign-in" state={{ returnTo:pathname + search }} />
}

export default PrivateRoute
