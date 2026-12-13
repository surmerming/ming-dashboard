import type { ReactNode } from 'react';
import { CONFIDENCE } from '../utils';

export function ScoreBadge({ score }: { score: number }) {
  return (
    <span className={`score-badge score-${score}`} title={`羊毛指数 ${score}/5`}>
      <span className="score-dots">
        {'●'.repeat(score)}
        <span className="score-empty">{'○'.repeat(5 - score)}</span>
      </span>
      <span className="score-num">{score}.0</span>
    </span>
  );
}

export function ConfidenceBadge({ value }: { value: string }) {
  const info = CONFIDENCE[value] || CONFIDENCE.medium;
  return (
    <span className={`conf-badge ${info.className}`} title={`信息置信度：${info.label}`}>
      {info.icon} {info.label}
    </span>
  );
}

export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'orange' | 'blue' | 'purple' }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export function RegionTag({ region }: { region: string }) {
  const tone = region === '国内' ? 'green' : region === '海外' ? 'blue' : 'purple';
  return <Tag tone={tone}>{region}</Tag>;
}
