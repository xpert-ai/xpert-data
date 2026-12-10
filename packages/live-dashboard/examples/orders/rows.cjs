module.exports = function orderRows() {
  return Array.from({ length: 1080 }, (_, i) => {
    const quantity = 1 + (i % 5),
      price = 25 + ((i * 13) % 600),
      discount = i % 4 ? 0 : Math.round(price * quantity * 0.15 * 100) / 100
    return {
      order_id: `ORDER-${i + 1}`,
      order_date: new Date(Date.UTC(2026, Math.floor(i / 180), (i % 28) + 1)).toISOString().slice(0, 10),
      user_id: `USER-${(i % 390) + 1}`,
      category_l1: ['家居', '数码', '服装', '食品', '个护', '运动'][Math.floor(Math.sqrt(i % 36))],
      category_l2: ['日常用品', '精选商品', '季节商品'][i % 3],
      category_l3: `品类-${(i % 24) + 1}`,
      quantity,
      currency: i % 9 ? 'CNY' : 'USD',
      original_amount: price * quantity,
      discount_amount: discount,
      paid_amount: Math.round((price * quantity - discount) * 100) / 100,
      discount_type: i % 4 ? '无优惠' : '优惠券',
      payment_method: ['支付宝', '微信支付', '银行卡'][i % 3],
    }
  })
}
