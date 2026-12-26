import { useParams } from 'react-router-dom';
import ArticleEditor from '@/components/ArticleEditor';
export default function UpdatePost() { const {postId}=useParams(); return <ArticleEditor key={postId} id={postId}/>; }
