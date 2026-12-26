import { useState } from 'react';
import CommentReports from './CommentReports';
import WorkspaceTable from './WorkspaceTable';

export default function DashboardComments() {
  const [version, setVersion] = useState(0);
  return <><CommentReports onRemoved={() => setVersion(value => value + 1)} /><WorkspaceTable key={version} type="comments" /></>;
}
