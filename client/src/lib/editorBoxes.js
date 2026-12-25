import { Quill } from 'react-quill-new';

// Note and spoiler are line formats, like alignment. The reader page joins
// neighbouring lines of the same kind into one box.
const Parchment = Quill.import('parchment');
Quill.register({ 'formats/box':new Parchment.ClassAttributor('box','box',{ scope:Parchment.Scope.BLOCK, whitelist:['note','spoiler'] }) });

export function boxHandler(value) {
  const range = this.quill.getSelection(true);
  const formats = this.quill.getFormat(range);
  // Tables and code cannot carry the box, so a spoiler there would show.
  if (formats.table || formats['code-block']) return;
  this.quill.formatLine(range,'box',value || false,'user');
}
