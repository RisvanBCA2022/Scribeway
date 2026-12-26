import T from 'prop-types';
import { useState } from "react";
import toast from "react-hot-toast";
import { app } from "@/firebase";
import { Button } from "./ui/button";
import { GoogleAuthProvider, signInWithPopup, getAuth } from "firebase/auth";
import { useDispatch } from "react-redux";
import { signInSuccess } from "@/redux/user/userSlice";
import { useNavigate } from "react-router-dom";

function OAuth({ returnTo = '/' }) {

    const [busy, setBusy] = useState(false);
    const dispatch=useDispatch()
    const navigate=useNavigate()

  const handleGoogleClick = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    setBusy(true);
    try {
      const auth = getAuth(app);
      const resultsFromGoogle = await signInWithPopup(auth, provider);
      const res=await fetch('/api/auth/google',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
            idToken: await resultsFromGoogle.user.getIdToken(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Google sign-in failed');
      if(res.ok){
        dispatch(signInSuccess(data))
        navigate(returnTo,{replace:true})
      }
    } catch (error) {
      toast.error(error.message || "Google sign-in failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex justify-center space-x-4 mt-4">
      <Button
        disabled={busy} type="button" variant="outline"
        onClick={handleGoogleClick}
        className="w-full"
      >
        <ChromeIcon className="h-5 w-5" aria-hidden="true" />
        <span className="ml-2">{busy ? "Connecting…" : "Continue with Google"}</span>
      </Button>
    </div>
  );
}

export default OAuth;

function ChromeIcon(props) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      x="0px"
      y="0px"
      width="100"
      height="100"
      viewBox="0 0 48 48"
    >
      <path
        fill="#fbc02d"
        d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12	s5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24s8.955,20,20,20	s20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"
      ></path>
      <path
        fill="#e53935"
        d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039	l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"
      ></path>
      <path
        fill="#4caf50"
        d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36	c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"
      ></path>
      <path
        fill="#1565c0"
        d="M43.611,20.083L43.595,20L42,20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571	c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"
      ></path>
    </svg>
  );
}

OAuth.propTypes = { returnTo:T.string };
