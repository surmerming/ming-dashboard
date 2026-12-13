import type { DatasetMeta } from '../types';

export default function Footer({ meta }: { meta: DatasetMeta }) {
  return (
    <footer className="site-footer">
      <h2>数据来源与口径</h2>
      <p>
        收录 {meta.total} 条服务情报，覆盖 {meta.sources.join('、')}。
      </p>
      <p>免费额度和价格以各平台官方页面为准。详情中可查看核实日期、置信度和来源链接。</p>
    </footer>
  );
}
