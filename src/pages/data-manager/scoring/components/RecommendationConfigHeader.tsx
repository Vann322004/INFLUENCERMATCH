export default function RecommendationConfigHeader({
  engineVersion,
  calibrationVersion,
}: {
  engineVersion?: string;
  calibrationVersion?: string;
}) {
  return (
    <header className="dm-config-header">
      <div className="dm-config-top-strip">
        <span className="dm-config-breadcrumb">
          Hệ thống dữ liệu / Thuật toán gợi ý / <strong>Cấu hình Four-Memory</strong>
        </span>
        <div className="dm-config-top-badges">
          {calibrationVersion && (
            <span className="dm-config-pill is-green">
              <i className="dm-dot-green" aria-hidden="true" />
              {calibrationVersion}
            </span>
          )}
          <span className="dm-config-pill is-purple">Tra cứu chính sách · Read-only</span>
        </div>
      </div>

      <div className="dm-config-title-row">
        <div>
          <h1>Cấu hình gợi ý Four-Memory</h1>
          <p>Tra cứu cấu hình đang sử dụng. Công cụ tra cứu chỉ giúp giải thích chính sách, không thay đổi hệ thống.</p>
        </div>
        {engineVersion && (
          <span className="dm-config-engine-badge">Engine: {engineVersion}</span>
        )}
      </div>
    </header>
  );
}
