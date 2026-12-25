import { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Textarea } from './ui/textarea';
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { getDownloadURL } from 'firebase/storage';
import { startImageUpload } from '@/lib/uploadImage';
import toast from "react-hot-toast";
import { CircularProgressbar } from "react-circular-progressbar";
import "react-circular-progressbar/dist/styles.css";
import {
  updateStart,
  updateSuccess,
  updateFailure,
  signOutSuccess,
} from "@/redux/user/userSlice";
import { AlertDestructive } from "./ErrorAlert";
import { DeleteDialog } from "./DeleteConfirm";


const DashBoardProfile = () => {
  const { currentUser, error, loading } = useSelector((state) => state.user);
  const [imageFileUrl, setImageFileUrl] = useState(null);
  const [imageFileUploadProgress, setImageFileUploadProgress] = useState(null);
  const [imageFileUploading, setImageFileUploading] = useState(false);
  const [updateUserSuccess, setUpdateUserSuccess] = useState(null);
  const [updateUserError, setUpdateUserError] = useState(null);
  const [formData, setFormData] = useState({});
  const filePickerRef = useRef();
  const dispatch = useDispatch();
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      uploadImage(file);
    }
  };

  const uploadImage = async (imageFile) => {
    setImageFileUploading(true);
    let uploadTask;
    try {
      ({ task:uploadTask } = await startImageUpload(imageFile,'avatars',currentUser));
    } catch (error) {
      toast.error(error.message); setImageFileUploading(false); return;
    }
    uploadTask.on(
      "state_changed",
      (snapshot) => {
        const progress =
          (snapshot.bytesTransferred / snapshot.totalBytes) * 100;

        setImageFileUploadProgress(progress.toFixed(0));
      },
      () => {
        toast.error("Could not upload your profile picture.");
        setImageFileUploadProgress(null);
        setImageFileUrl(null);
        setImageFileUploading(false);
      },
      () => {
        getDownloadURL(uploadTask.snapshot.ref).then((downloadURL) => {
          setImageFileUrl(downloadURL);
          setFormData(previous => ({ ...previous, profilePicture: downloadURL }));
          setImageFileUploading(false);
        }).catch(() => { toast.error('Could not load your uploaded picture.'); setImageFileUploading(false); });
      }
    );
  };

  const handleChange = (e) => {
    const {id,value} = e.target;
    setFormData(previous=>{
      const next = {...previous,[id]:value};
      if (id === 'password' && !value) delete next.password;
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUpdateUserError(null);
    setUpdateUserSuccess(null);
    if (Object.keys(formData).length === 0) {
      setUpdateUserError("No changes made");
      return;
    }
    if (imageFileUploading) {
      setUpdateUserError("Please wait for image to upload");
      return;
    }
    try {
      dispatch(updateStart());
      const res = await fetch(`/api/user/update/${currentUser._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) {
        dispatch(updateFailure(data.message));
        setUpdateUserError(data.message);
      } else {
        dispatch(updateSuccess(data));
        setFormData({});
        setUpdateUserSuccess("User's profile updated successfully");
      }
    } catch (error) {
      dispatch(updateFailure(error.message));
      setUpdateUserError(error.message);
    }
  };

  const handleSignout = async () => {
    try {
      const res = await fetch("/api/user/signout", {
        method: "POST",
      });

      if (!res.ok) throw Error();
      dispatch(signOutSuccess());
    } catch { toast.error('Could not sign out.'); }
  };

  return (
    <div className="profile-panel max-w-lg w-full">

      <form onSubmit={handleSubmit}>
        <fieldset disabled={loading} className="flex min-w-0 flex-col gap-4">
        <input
          type="file" disabled={imageFileUploading}
          accept="image/*"
          onChange={handleImageChange}
          ref={filePickerRef}
          hidden
        />
        <button type="button" aria-label="Change profile picture"
          className="relative w-20 h-20 self-start cursor-pointer overflow-hidden bg-muted"
          onClick={() => filePickerRef.current.click()}
        >
          {imageFileUploadProgress && (
            <CircularProgressbar
              value={imageFileUploadProgress || 0}
              text={`${imageFileUploadProgress}%`}
              strokeWidth={5}
              styles={{
                root: {
                  height: "100%",
                  width: "100%",
                  position: "absolute",
                  top: 0,
                  left: 0,
                },
                path: {
                  stroke: "var(--accent-ink)",
                },
              }}
            />
          )}
          <img
            src={imageFileUrl || currentUser.profilePicture}
            alt="user"
            className={` w-full h-full border-2 border-border object-cover ${
              imageFileUploadProgress &&
              imageFileUploadProgress < 100 &&
              "opacity-60"
            }`}
          />
        </button>

        <label htmlFor="username">Username</label><Input
          type="text"
          id="username"
          placeholder="username"
          value={formData.username ?? currentUser.username}
          onChange={handleChange}
        />
        <label htmlFor="bio">Author bio</label>
        <Textarea id="bio" rows={4} maxLength={300} aria-describedby="bio-note"
          value={formData.bio ?? currentUser.bio ?? ''} onChange={handleChange}/>
        <small id="bio-note">Optional. Shown publicly alongside your published articles.</small>
        <label htmlFor="email">Email address</label><Input
          type="email"
          id="email" readOnly
          placeholder="email"
          defaultValue={currentUser.email}
          onChange={handleChange}
        />
        <label htmlFor="password">New password</label><Input
          type="password"
          onChange={handleChange}
          id="password" autoComplete="new-password" value={formData.password || ''}
          placeholder="password"
        />
        <Button
          type="submit"
          disabled={loading || imageFileUploading}

        >
          {loading ? "Loading..." : "Update"}
        </Button>
        </fieldset>
      </form>
      <div className="text-muted-foreground flex flex-wrap justify-between gap-3 mt-5">
        {/* <span className="cursor-pointer">Delete Account</span> */}
        {!currentUser.isAdmin && <DeleteDialog />}
        <Button type="button" variant="outline" onClick={handleSignout}>
          Sign out
        </Button>
      </div>
      {updateUserSuccess && (
        <AlertDestructive
          description={updateUserSuccess}
          variant="success"
          title="Success"
        />
      )}
      {updateUserError && (
        <AlertDestructive
          description={updateUserError}
          variant="error"
          title="Error"
        />
      )}
      {error && (
        <AlertDestructive description={error} variant="error" title="Error" />
      )}
    </div>
  );
};

export default DashBoardProfile;
