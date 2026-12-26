import mongoose from 'mongoose';
import { formats } from '../../shared/formats.js';
import { listOrders } from '../../shared/lists.js';
import { reviewKinds } from '../../shared/review.js';

const seriesSchema = new mongoose.Schema({
  name: {type:String,required:true,maxlength:80},
  key: {type:String,required:true},
  part: {type:Number,required:true,min:1,max:9999,validate:Number.isInteger}
},{_id:false});

const score = { type:Number, min:0, max:10 };
const reviewSchema = new mongoose.Schema({
  kind: { type:String, enum:reviewKinds },
  score,
  verdict: String,
  parts: { type:[new mongoose.Schema({ name:String, score },{_id:false})], default:undefined },
  good: { type:[String], default:undefined },
  bad: { type:[String], default:undefined },
  platforms: String,
  testedOn: String,
  copy: String,
},{_id:false});

const editorialFields = {
  format: { type:String, enum:formats },
  subject: { type:String, maxlength:100 },
  checked: { type:String, maxlength:160 },
  listOrder: { type:String, enum:[...Object.keys(listOrders), null] },
  review: { type:reviewSchema, default:undefined },
  series: { type:seriesSchema, default:undefined },
  content: { type:String, required:true },
  seoTitle: { type:String, trim:true, maxlength:80 },
  seoDescription: { type:String, trim:true, maxlength:200 },
  description: { type:String, maxlength:400 },
  imageAlt: { type:String, maxlength:300 },
  imageCredit: { type:String, maxlength:200 },
  // The cover's main colour, or empty for the ordinary accent.
  imageColor: { type:String, maxlength:7 },
  tags: { type:[String], default:undefined },
  featured: Boolean,
};

// The subdocument ID changes on every save and doubles as a concurrency token.
const workingCopySchema = new mongoose.Schema({
  ...editorialFields,
  savedAt: {type:Date,default:Date.now},
  submittedAt: Date,
  title: {type:String,required:true},
  category: String,
  image: String,
});

const postSchema = new mongoose.Schema(
  {
    ...editorialFields,
    publishedAt: Date,
    workingCopy: { type:workingCopySchema, select:false },
    olderRevisions: { type: [mongoose.Schema.Types.Mixed], select: false, default: undefined },
    previousRevision: { type: mongoose.Schema.Types.Mixed, select: false },
    // The owner's private note when a submission is sent back.
    reviewNote: { type:String, maxlength:1000, select:false },
    status: { type: String, enum: ['draft', 'pending', 'published', 'scheduled', 'archived'], default: 'published' },
    userId: {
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

postSchema.index({ status: 1, publishedAt: -1 });
postSchema.index({ featured: 1, publishedAt: -1, _id: -1 }, { partialFilterExpression:{featured:true} });
postSchema.index({userId:1,'series.key':1,'series.part':1}, {
  unique:true, partialFilterExpression:{'series.key':{$type:'string'}}
});
postSchema.index({ tags: 1, status: 1 });
postSchema.index({ userId: 1, updatedAt: -1, _id: -1 });
postSchema.index({ updatedAt: -1, _id: -1 });
postSchema.index({ publishedAt: -1, _id: -1 });
postSchema.index({ status: 1, updatedAt: -1 });
postSchema.index({ category: 1, status: 1, updatedAt: -1 });

const Post = mongoose.model('Post', postSchema);

export default Post;