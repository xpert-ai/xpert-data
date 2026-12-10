module.exports = function weatherRows() {
  const cities = [
    ['广东', '广州市', 23.13, 113.26],
    ['浙江', '杭州市', 30.27, 120.15],
    ['福建', '福州市', 26.08, 119.3],
    ['四川', '成都市', 30.57, 104.07],
    ['河南', '郑州市', 34.75, 113.62],
    ['湖北', '武汉市', 30.59, 114.31],
  ]
  return Array.from({ length: 360 }, (_, i) => {
    const city = cities[i % cities.length]
    return {
      alert_id: `ALERT-${i + 1}`,
      issued_date: `2026-10-${String((i % 30) + 1).padStart(2, '0')}`,
      province: city[0],
      city: city[1],
      latitude: city[2],
      longitude: city[3],
      hazard: ['暴雨', '台风', '高温', '雷电'][i % 4],
      level: ['蓝色', '黄色', '橙色', '红色'][Math.floor(i / 7) % 4],
      issuing_authority: `${city[1]}气象台（演示）`,
    }
  })
}
