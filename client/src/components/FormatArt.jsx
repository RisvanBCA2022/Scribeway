import T from 'prop-types';
import { articleFormat } from '@/lib/formats';

// Decorative drawings for posts without a cover. Colours are chosen for each format's tile.
const drawings = {
  news: <>
    <rect x="52" y="30" width="150" height="100" fill="#FFFFFF" />
    {[210,170,190].map((width, index) => <rect key={index} x="226" y={34 + index * 36} width={width} height="18" fill={index === 0 ? '#FFC53D' : '#FFFFFF'} />)}
    <circle cx="127" cy="80" r="28" fill="#15171C" />
  </>,
  review: <>
    <circle cx="372" cy="62" r="40" fill="#FFF4D2" />
    {[34,58,46,84,70,112].map((height, index) => <rect key={index} x={44 + index * 46} y={160 - height} width="34" height={height} fill={index === 5 ? '#FFFFFF' : '#15171C'} />)}
    <path d="M0 160h480" stroke="#15171C" strokeWidth="8" />
  </>,
  guide: <>
    <path d="M30 124C110 18 150 150 236 78S350 34 450 92" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeDasharray="2 16" strokeLinecap="round" />
    {[[30,124],[120,76],[236,78],[340,50],[450,92]].map(([x,y], index) => <circle key={x} cx={x} cy={y} r="15" fill={index < 3 ? '#FFC53D' : '#1B7048'} stroke="#FFFFFF" strokeWidth="6" />)}
  </>,
  list: <>
    {[0,1,2].map(row => <g key={row}><rect x="70" y={24 + row * 42} width="30" height="30" fill={row ? '#FFFFFF' : '#FFC53D'} /><rect x="118" y={32 + row * 42} width={[250,200,226][row]} height="14" fill="#FFFFFF" /></g>)}
  </>,
  tutorial: <>
    {[0,1,2,3,4].map(step => <rect key={step} x={60 + step * 74} y={120 - step * 24} width="62" height={40 + step * 24} fill={step === 4 ? '#FFC53D' : 'none'} stroke={step === 4 ? '#FFC53D' : '#FFFFFF'} strokeWidth="5" />)}
  </>,
  essay: <>
    <path d="M96 118a46 46 0 0 1 46-86v24a22 22 0 0 0-22 22h22v40ZM196 118a46 46 0 0 1 46-86v24a22 22 0 0 0-22 22h22v40Z" fill="#15171C" />
    {[180,132,156].map((width, index) => <rect key={index} x="272" y={44 + index * 30} width={width} height="12" fill={index === 1 ? '#FFFFFF' : '#15171C'} />)}
  </>,
  article: <>
    <rect x="92" y="26" width="112" height="112" fill="#FFFFFF" />
    <rect x="152" y="58" width="112" height="112" fill="#15171C" />
    <circle cx="330" cy="82" r="50" fill="none" stroke="#15171C" strokeWidth="14" />
  </>,
};

export default function FormatArt({ format }) {
  return <svg className="format-art" aria-hidden="true" viewBox="0 0 480 160" preserveAspectRatio="xMidYMid slice">{drawings[articleFormat(format)]}</svg>;
}

FormatArt.propTypes = { format:T.string };
