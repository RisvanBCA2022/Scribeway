import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    publishedAt: Date,
    description: { type: String, maxlength: 400 },
    imageAlt: { type: String, maxlength: 300 },
    imageCredit: { type: String, maxlength: 200 },
    tags: { type:[String], default:undefined },
    featured: Boolean,
    previousRevision: { type: mongoose.Schema.Types.Mixed, select: false },
    status: { type: String, enum: ['draft', 'published'], default: 'published' },
    userId: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
      unique: true,
    },
    image: {
      type: String,
      default:
        'https://www.hostinger.com/tutorials/wp-content/uploads/sites/2/2021/09/how-to-write-a-blog-post.png',
    },
    category: {
      type: String,
      default: 'uncategorized',
    },
    slug: {
      type: String,
      required: true,
      unique: true,
    },
  },
  { timestamps: true }
);

postSchema.index({ userId: 1, updatedAt: -1 });
postSchema.index({ status: 1, updatedAt: -1 });
postSchema.index({ category: 1, status: 1, updatedAt: -1 });

const Post = mongoose.model('Post', postSchema);

export default Post;