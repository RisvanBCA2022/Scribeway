import { articleShape } from '@/lib/articleShape';
import { useState } from 'react';
import { Eye } from 'lucide-react';
import ReviewPanel, { ReviewFacts } from './ReviewPanel';
import ReaderHeading from './ReaderHeading';
import { Button } from './ui/button';
import { coverColors } from '@/lib/coverColor';
import { articleMarkup } from '@/lib/articleMarkup';
import { rootAttributes, usePreferences } from '@/lib/preferences';
import themeStyles from '../theme.css?raw';
import articleStyles from '../reading.css?raw';

const fontUrl = document.querySelector('link[rel="stylesheet"][href^="https://fonts.googleapis.com"]')?.href || '';
const policy = "default-src 'none'; img-src https: data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action 'none'; base-uri 'none'";

export default function DraftPreview({ draft }) {
  const [open, setOpen] = useState(false);
  const { preferences } = usePreferences();
  const attributes = Object.entries(rootAttributes(preferences)).map(([name,value]) => name + '="' + value + '"').join(' ');
  const html = !open ? '' : '<!doctype html><html lang="en" ' + attributes + '><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy +
    '"><link rel="stylesheet" href="' + fontUrl.replaceAll('&', '&amp;') + '"><style>' + themeStyles + articleStyles +
    'body{margin:16px;background:var(--surface);color:var(--ink)}</style></head><body><div class="post-content">' + articleMarkup(draft.content || '', draft.format === 'list' ? { order:draft.listOrder } : undefined).html + '</div></body></html>';

  return (
    <section className="preview-area">
      <Button variant="outline" type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <Eye size={16} className="mr-2" aria-hidden="true" />{open ? 'Close preview' : 'Preview article'}
      </Button>
      {open && <section className="draft-preview" style={coverColors(draft.imageColor) || undefined} aria-label="Private article preview">
        <p className="preview-note">Private preview. The published version applies the server’s formatting and media rules. Videos, enlarged images and code colours work after publishing.</p>
        <ReaderHeading post={draft} preview />
        {draft.format === 'review' && draft.review && <><ReviewPanel review={draft.review} /><ReviewFacts review={draft.review} /></>}
        <iframe sandbox="" title="Draft article body" srcDoc={html} />
      </section>}
    </section>
  );
}

DraftPreview.propTypes = { draft:articleShape.isRequired };
