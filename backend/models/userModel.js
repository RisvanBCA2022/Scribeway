import mongoose from "mongoose";

const preferencesSchema = new mongoose.Schema({ theme:String, font:String, size:Number, width:String }, { _id:false });

const interestsSchema = new mongoose.Schema({ topics:[String], formats:[String] }, { _id:false });

const writeRequestSchema = new mongoose.Schema({ message:{type:String,maxlength:500}, askedAt:Date, declinedAt:Date }, { _id:false });

const userSchema = new mongoose.Schema({
    bio: { type:String, trim:true, maxlength:300 },
    bookmarks: { type:[mongoose.Schema.Types.ObjectId], select:false, default:undefined },
    preferences: { type:preferencesSchema, select:false },
    interests: { type:interestsSchema, select:false },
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
    // Unset for writers approved before review existed, who publish directly.
    reviewPosts: Boolean,
    writeRequest: { type:writeRequestSchema, default:undefined },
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