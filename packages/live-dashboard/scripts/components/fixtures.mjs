export function fixture(kind) {
  const categories = ['华东', '华南', '华北', '西部'],
    periods = ['01月', '02月', '03月', '04月', '05月', '06月']
  const series = periods.flatMap((category, i) =>
    ['线上', '门店', '合作'].map((series, j) => ({
      category,
      series,
      value: Math.round((50 + i * 13 + j * 17) * (1 + (i % 3) * 0.1))
    }))
  )
  const ranks = categories.map((category, i) => ({
    category,
    value: [286000, 214000, 178000, 132000][i]
  }))
  const samples = categories.flatMap((category, i) =>
    Array.from({ length: 24 }, (_, j) => ({
      category,
      value: 40 + i * 15 + Math.round(Math.sin(j * 2.1) * 15 + j * 1.1)
    }))
  )
  switch (kind) {
    case 'trend-comparison':
      return periods.map((category, i) => ({
        category,
        value: [12000, 14500, 13800, 17600, 19200, 22400][i]
      }))
    case 'combo-chart':
      return periods.map((category, i) => ({
        category,
        value: [12000, 14500, 13800, 17600, 19200, 22400][i],
        secondary: [0.12, 0.15, 0.14, 0.18, 0.21, 0.23][i]
      }))
    case 'percent-stacked':
    case 'multi-series':
    case 'small-multiples':
    case 'matrix-heatmap':
    case 'radar':
      return series
    case 'waterfall':
      return [
        { category: '新增客户', value: 320000 },
        { category: '复购增长', value: 180000 },
        { category: '价格影响', value: -75000 },
        { category: '渠道拓展', value: 210000 },
        { category: '流失客户', value: -90000 }
      ]
    case 'pareto':
    case 'donut':
    case 'ranking':
      return [
        ...ranks,
        { category: '东北', value: 84000 },
        { category: '海外', value: 42000 }
      ]
    case 'histogram':
      return samples.map((r) => ({ value: r.value }))
    case 'box-plot':
      return [...samples, { category: '华东', value: 135 }]
    case 'treemap':
    case 'sunburst':
      return ['软件', '服务'].flatMap((group, i) =>
        ['企业版', '专业版', '基础版'].map((category, j) => ({
          group,
          category,
          value: [240000, 150000, 90000][j] * (1 - i * 0.2)
        }))
      )
    case 'sankey':
      return [
        { source: '搜索', target: '试用', value: 140 },
        { source: '广告', target: '试用', value: 90 },
        { source: '推荐', target: '试用', value: 70 },
        { source: '试用', target: '订阅', value: 180 },
        { source: '试用', target: '流失', value: 120 },
        { source: '订阅', target: '续费', value: 140 },
        { source: '订阅', target: '到期', value: 40 }
      ]
    case 'calendar-heatmap':
      return Array.from({ length: 84 }, (_, i) => ({
        date: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
        value:
          i % 11 === 0 ? 0 : Math.round(35 + 25 * Math.sin(i) + (i % 7) * 8)
      }))
    case 'bullet':
    case 'target-progress':
      return ranks.map((r, i) => ({
        ...r,
        target: [250000, 240000, 160000, 170000][i]
      }))
    case 'dumbbell':
      return categories.map((category, i) => ({
        category,
        before: [120, 170, 90, -30][i],
        after: [165, 140, 155, 25][i]
      }))
    case 'scatter-bubble':
      return Array.from({ length: 28 }, (_, i) => ({
        category: `客户 ${i + 1}`,
        x: 10 + ((i * 17) % 85),
        y: 12 + ((i * 29) % 85),
        size: 10 + ((i * 13) % 70)
      }))
    case 'funnel':
      return [
        { category: '访问', value: 100000 },
        { category: '注册', value: 42000 },
        { category: '试用', value: 28000 },
        { category: '付费', value: 16000 }
      ]
    case 'detail-table':
      return Array.from({ length: 28 }, (_, i) => ({
        date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
        category: categories[i % 4],
        value: 12500 + i * 650
      }))
    case 'metric-card':
      return [{ label: '本月销售额', value: 1286400, previous: 1132000 }]
    case 'metric-group':
      return [
        { label: '销售额', value: 1286400, previous: 1132000 },
        { label: '订单数', value: 12480, previous: 11900 },
        { label: '新增客户', value: 860, previous: 920 }
      ]
    case 'pivot-table':
      return ['华东', '华南'].flatMap((group, g) =>
        ['企业版', '专业版'].flatMap((category, i) =>
          ['Q1', 'Q2', 'Q3'].map((series, j) => ({
            group,
            category,
            series,
            value: 12000 + g * 3000 + i * 2500 + j * 3500
          }))
        )
      )
    case 'event-timeline':
      return [
        {
          date: '2026-11-01',
          label: '新品发布',
          description: '上线企业协作功能，开始观察新增试用。'
        },
        {
          date: '2026-11-08',
          label: '渠道活动',
          description: '合作渠道推广上线，记录渠道转化。'
        },
        {
          date: '2026-11-15',
          label: '版本更新',
          description: '更新引导体验，持续追踪留存表现。'
        },
        {
          date: '2026-11-22',
          label: '阶段复盘',
          description: '核对指标定义与数据完整性。'
        }
      ]
    default:
      return []
  }
}
export function previewOptions(kind) {
  return {
    labels: {
      category: '区域',
      value: '销售额',
      series: '渠道',
      date: '日期',
      secondary: '转化率',
      target: '目标',
      before: '上期',
      after: '本期',
      x: '消费频次',
      y: '客户价值',
      size: '规模',
      label: '指标',
      description: '说明',
      source: '来源',
      group: '业务组'
    },
    ...(kind === 'waterfall' ? { start: 800000 } : {}),
    ...(kind === 'radar' ? { max: 180 } : {}),
    ...(['date-range'].includes(kind)
      ? { today: '2026-12-08', from: '2026-11-09', to: '2026-12-08' }
      : {}),
    ...(kind === 'number-range' ? { from: 100, to: 500 } : {}),
    ...(['option-filter', 'segmented-filter'].includes(kind)
      ? {
          choices: [
            { label: '全部渠道', value: '' },
            { label: '线上商城', value: 'online' },
            { label: '线下门店', value: 'store' },
            { label: '合作伙伴', value: 'partner' }
          ]
        }
      : {}),
    ...(kind === 'analysis-note'
      ? {
          level: 'info',
          text: '本期增长主要来自线上渠道。',
          details:
            '合成演示说明：结合完整查询结果检查分母、时间范围与统计口径。'
        }
      : {})
  }
}
