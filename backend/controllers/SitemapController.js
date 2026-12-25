import { SitemapStream, streamToPromise } from 'sitemap'; // Import SitemapStream and streamToPromise from sitemap

import Post from "../models/postModel.js";

import { formats, articleFormat } from '../../shared/formats.js';
import { editorialSection } from '../../shared/topics.js';
import { authorPath, formatPath, topicPath } from '../../shared/listings.js';
import { scoringPage } from '../../shared/site.js';
import { publicSite } from '../utils/site.js';
import User from '../models/userModel.js';
import { publishedArticles, publicationOrigin } from '../utils/publication.js';

export const generateSitemap = async (req, res) => {
  try {
    const urls = [{ url: "/" }];
    const scoring = scoringPage(publicSite());
    if (scoring) urls.push({ url: scoring.path });
    const posts = await Post.find(publishedArticles, "slug publishedAt updatedAt createdAt format category userId").exec();

    posts.forEach((post) => {
      urls.push({
        url: `/posts/${post.slug}`,
        changefreq: "weekly",
        priority: 0.7,
        lastmodISO: (post.publishedAt > post.updatedAt ? post.publishedAt : post.updatedAt).toISOString(),
      });
    });

    const used = new Set(posts.map((post) => articleFormat(post.format)));
    const sections = new Set(posts.map((post) => editorialSection(post.category)).filter(Boolean));
    const ids = [...new Set(posts.map((post) => post.userId))].filter((id) => /^[a-f0-9]{24}$/i.test(id));
    const authors = await User.find({ _id: { $in: ids } }).select("username").lean();
    for (const path of [...formats.filter((format) => used.has(format)).map(formatPath), ...[...sections].map(topicPath),
      ...authors.map((author) => authorPath(author.username))]) urls.push({ url: path, changefreq: "weekly", priority: 0.5 });

    const stream = new SitemapStream({ hostname: publicationOrigin() });

    urls.forEach((url) => {
      stream.write(url);
    });
    stream.end();

    const xml = await streamToPromise(stream);
    res.header("Content-Type", "application/xml");
    res.send(xml);
  } catch (error) {
    console.error("Error generating sitemap:", error);
    res.status(500).send("Internal Server Error");
  }
};
