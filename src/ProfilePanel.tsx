import { useState, useEffect, useCallback } from 'react';
import { fetchCoreProfile } from './api';

/** 字段显示配置 */
const FIELD_CONFIG: Array<{ key: string; label: string; icon: string }> = [
  { key: 'travelStyle', label: '旅行风格', icon: '🎒' },
  { key: 'budget', label: '预算偏好', icon: '💰' },
  { key: 'interests', label: '兴趣方向', icon: '✨' },
  { key: 'visitedPlaces', label: '去过的地方', icon: '📍' },
  { key: 'companions', label: '同行伙伴', icon: '👥' },
];

export function ProfilePanel({ onClose }: { onClose?: () => void }) {
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchCoreProfile();
      setProfile(data);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const formatValue = (val: unknown): string => {
    if (val === null || val === undefined || val === '') return '(待了解)';
    if (Array.isArray(val)) return val.length === 0 ? '(待了解)' : val.join('、');
    return String(val);
  };

  const isEmpty = (val: unknown): boolean => {
    if (val === null || val === undefined || val === '') return true;
    if (Array.isArray(val)) return val.length === 0;
    return false;
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      minHeight: 0,
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 16px',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(0,0,0,0.85)' }}>
          旅行者画像
        </span>
        {onClose && (
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(0,0,0,0.35)',
              fontSize: 18,
              cursor: 'pointer',
              padding: '0 4px',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        )}
      </div>

      {/* Content */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '16px',
      }}>
        {loading ? (
          <div style={{
            textAlign: 'center',
            color: 'rgba(0,0,0,0.35)',
            fontSize: 13,
            paddingTop: 40,
          }}>
            加载中...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {FIELD_CONFIG.map(({ key, label, icon }) => {
              const val = profile?.[key];
              const empty = isEmpty(val);
              return (
                <div
                  key={key}
                  style={{
                    background: 'rgba(0,0,0,0.03)',
                    borderRadius: 12,
                    padding: '12px 14px',
                    border: '1px solid rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{
                    fontSize: 11,
                    color: 'rgba(0,0,0,0.45)',
                    marginBottom: 6,
                    fontWeight: 500,
                  }}>
                    {icon} {label}
                  </div>
                  <div style={{
                    fontSize: 13,
                    color: empty ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.80)',
                    lineHeight: 1.5,
                    fontStyle: empty ? 'italic' : 'normal',
                  }}>
                    {formatValue(val)}
                  </div>
                </div>
              );
            })}

            <div style={{
              marginTop: 8,
              padding: '10px 14px',
              fontSize: 12,
              color: 'rgba(0,0,0,0.30)',
              textAlign: 'center',
              lineHeight: 1.5,
            }}>
              画像会随对话自动更新
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
