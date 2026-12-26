
import toast from 'react-hot-toast';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDispatch, useSelector } from "react-redux";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { askPath } from "@/lib/signInReturn";
import { signOutSuccess } from "@/redux/user/userSlice";

// The menu's content is only mounted while it is open, so this checks each time.
function WriteRequestsLabel() {
  const [total,setTotal] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/user/write-requests',{signal:controller.signal}).then(response => response.ok ? response.json() : null)
      .then(data => { if (data && !controller.signal.aborted) setTotal(data.total); }).catch(() => {});
    return () => controller.abort();
  },[]);
  return <>Write requests{total > 0 && ' ('+total+')'}</>;
}

export function DropdownMenuCheckboxes() {
  const { currentUser } = useSelector((state) => state.user);
  const dispatch=useDispatch()

  const handleSignout=async ()=>{
    try {
      const res = await fetch('/api/user/signout',{
        method:"POST"
      })

      const data = await res.json()
      if(!res.ok){
        toast.error(data.message || 'Could not sign out.')
      } else {
        dispatch(signOutSuccess())

      }

    } catch { toast.error('Could not sign out.'); }
  }

  return (
    // A modal menu hides the page's scroll bar, which makes the page jump sideways.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Account menu"><Avatar>
          <AvatarImage src={currentUser.profilePicture} alt="profilePicture" />
          <AvatarFallback>{(currentUser.username || 'U').slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel>{currentUser.username}</DropdownMenuLabel>
        <DropdownMenuItem>{currentUser.email}</DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={`/dashboard?tab=profile`}>Profile</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/settings#interests">Your interests</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/settings">Reading settings</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/dashboard?tab=saved">Reading list</Link></DropdownMenuItem>
        {(currentUser.isAdmin || currentUser.role==='creator') && <><DropdownMenuItem asChild><Link to="/dashboard?tab=posts">Articles</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/create-post">Write an article</Link></DropdownMenuItem></>}
        {currentUser.isAdmin ? <DropdownMenuItem asChild><Link to="/dashboard?tab=requests"><WriteRequestsLabel/></Link></DropdownMenuItem>
          : currentUser.role !== 'creator' && <DropdownMenuItem asChild><Link to={askPath}>Write for us</Link></DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignout}>
          <LogOut className="mr-2 h-4 w-4 text-[var(--danger)]" />
          <span className="text-[var(--danger)]">Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
