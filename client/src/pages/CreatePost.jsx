import { useSearchParams } from 'react-router-dom';
import ArticleEditor from '@/components/ArticleEditor';
export default function CreatePost() {
  const [params] = useSearchParams();
  const source = params.get('copy');
  return <ArticleEditor key={source || 'new'} source={source}/>;
}
