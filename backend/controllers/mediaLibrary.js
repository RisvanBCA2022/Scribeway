import sanitizeHtml from 'sanitize-html';
import Post from '../models/postModel.js';
import { errorHandler } from '../utils/errorHandler.js';

const pageSize = 8;
const placeholder = 'https://www.hostinger.com/tutorials/wp-content/uploads/sites/2/2021/09/how-to-write-a-blog-post.png';

// Only collect public image attributes. Never return article bodies, historical
// snapshots or storage credentials, and never fetch user-supplied URLs here.
export function articleImages(posts) {
  const images = new Map();
  for (const post of posts) {
    function add(src,alt,credit) {
      if (typeof src !== 'string' || src.length > 4096 || src === placeholder || images.has(src)) return;
      let url;
      try { url = new URL(src); } catch { return; }
      if (url.protocol !== 'https:' || url.username || url.password) return;
      images.set(src,{src,alt:(alt || '').slice(0,300),credit:(credit || '').slice(0,200),title:post.title});
    }
    for (const source of [post.workingCopy,post]) {
      if (!source) continue;
      add(source.image,source.imageAlt,source.imageCredit);
      if (!source.content?.includes('<img')) continue;
      sanitizeHtml(source.content,{
        allowedTags:['img'],allowedAttributes:{img:['src','alt']},
        exclusiveFilter(frame) {
          if (frame.tag === 'img') add(frame.attribs.src,frame.attribs.alt);
          return true;
        }
      });
    }
  }
  return [...images.values()];
}

export async function mediaLibrary(req,res,next) {
  try {
    const {before} = req.query;
    const filter = {userId:req.user.id};
    if (before !== undefined) {
      const parts = typeof before === 'string' && /^(\d{1,15})-([a-f0-9]{24})$/.exec(before);
      if (!parts) throw errorHandler(400,'Invalid media cursor.');
      const updatedAt = new Date(Number(parts[1]));
      filter.$or = [{updatedAt:{$lt:updatedAt}},{updatedAt,_id:{$lt:parts[2]}}];
    }
    const rows = await Post.find(filter).sort({updatedAt:-1,_id:-1}).limit(pageSize+1)
      .select('title updatedAt content image imageAlt imageCredit workingCopy.content workingCopy.image workingCopy.imageAlt workingCopy.imageCredit').lean();
    const more = rows.length > pageSize;
    if (more) rows.pop();
    const last = rows.at(-1);
    res.set('Cache-Control','private, no-store').json({
      images:articleImages(rows), next:more ? last.updatedAt.getTime()+'-'+last._id : null
    });
  } catch (error) { next(error); }
}
