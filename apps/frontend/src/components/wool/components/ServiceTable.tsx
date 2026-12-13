import type { Service, ViewMode } from '../types';
import { truncate } from '../utils';
import { ConfidenceBadge, RegionTag, ScoreBadge } from './atoms';

interface Props {
  services: Service[];
  view: ViewMode;
  onSelect: (service: Service) => void;
}

export default function ServiceTable({ services, view, onSelect }: Props) {
  return (
    <div className="table-wrap">
      <table className="service-table">
        <thead>
          <tr>
            <th>平台</th>
            <th>服务 / 模型</th>
            <th>地区</th>
            <th>免费类型</th>
            <th>{view === 'paid' ? '付费价格' : '免费额度'}</th>
            <th>羊毛指数</th>
            <th>置信度</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {services.map((service) => (
            <tr key={service.id} onClick={() => onSelect(service)}>
              <td className="cell-platform">{service.platform}</td>
              <td className="cell-service" title={service.service}>
                {truncate(service.service, 44)}
              </td>
              <td>
                <RegionTag region={service.region} />
              </td>
              <td>
                <span className="table-free-type">{service.free_type}</span>
                {service.is_limited && <span className="table-limited">⏳</span>}
              </td>
              <td className="cell-quota" title={view === 'paid' ? service.paid_price || '' : service.free_quota}>
                {truncate(view === 'paid' ? service.paid_price || '—' : service.free_quota, 68)}
              </td>
              <td>
                <ScoreBadge score={service.wool_score} />
              </td>
              <td>
                <ConfidenceBadge value={service.confidence} />
              </td>
              <td>
                <button
                  className="table-detail-button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(service);
                  }}
                >
                  详情
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
