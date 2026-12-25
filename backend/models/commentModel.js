import mongoose from "mongoose";

const commentSchema = mongoose.Schema(
  {
    content: {
      type: String,
      required: true,
    },
    postId: {
      type: String,
      required: true,
    },
    userId: {
      type: String,
      required: true,
    },
    // Replies point at the first comment of their thread, never at another reply.
    parentId: { type: mongoose.Schema.Types.ObjectId },
    // The person a reply answers when that was itself a reply.
    replyTo: { type: String },
    deleted: { type: Boolean },
    likes: {
      type: Array,
      default: [],
    },
    numberOfLikes: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

commentSchema.index({ postId: 1, createdAt: -1, _id: -1 });

commentSchema.index({ parentId: 1, createdAt: 1, _id: 1 });

const Comment = mongoose.model('Comment',commentSchema)

export default Comment