module.exports = function bookingRows() {
  return Array.from({ length: 720 }, (_, i) => ({
    booking_id: `DEMO-${i + 1}`,
    arrival_date: new Date(Date.UTC(2024, Math.floor(i / 60), (i % 28) + 1)).toISOString().slice(0, 10),
    is_cancelled: i % 7 === 0 || i % 11 === 0,
    adr: 70 + ((i * 17) % 130),
    nights: 1 + (i % 7),
    hotel: i % 2 ? 'City Hotel' : 'Resort Hotel',
    channel: ['Direct', 'Online TA', 'Corporate'][i % 3],
    lead_time: (i * 13) % 180,
    deposit_type: i % 5 ? 'No Deposit' : 'Non Refund',
    country: ['PRT', 'GBR', 'FRA', 'DEU'][i % 4],
    reserved_room: ['A', 'B', 'C'][i % 3],
    assigned_room: i % 9 ? ['A', 'B', 'C'][i % 3] : 'D',
  }))
}
