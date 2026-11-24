import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    username:{
        type:String,
        required:true,
        unique:true
    },
    email:{
        type:String,
        required:true,
        unique:true
    },
    password:{
        type:String,
        required:true
    },
    resetDigest:{type:String,select:false},
    resetRequestedAt:{type:Date,select:false},
    resetExpires:{type:Date,select:false},
    creatorApproved: { type:Boolean, default:false },
    sessionVersion: { type: Number, default: 0 },
    linkedPasswordVerified: { type: Boolean, default: false, select: false },
    googleUid: { type: String, unique: true, sparse: true },
    profilePicture: {
        type: String,
        default:
          'https://cdn.pixabay.com/photo/2015/10/05/22/37/blank-profile-picture-973460_960_720.png',
      },
      isAdmin: {
        type: Boolean,
        default: false,
      },
      role: {
        type: String,
        enum: ['user', 'admin'], 
        default: 'user',         
      },
    },
    {timestamps:true})

const User=mongoose.model('User',userSchema)

export default User