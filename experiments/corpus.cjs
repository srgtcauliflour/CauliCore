// Synthetic sources only. Each family owns every revision it produces.
function noise(n, seed) {
  return Buffer.from(Array.from({length:n}, () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return seed & 255
  }))
}
function rows(n, make) {
  return Array.from({length:n}, (_,i) => make(i)).join('\n')+'\n'
}
function wave(samples) {
  const header = Buffer.from('524946460000000057415645666d74201000000001000100401f0000401f0000010008006461746100000000','hex')
  header.writeUInt32LE(36+samples.length,4)
  header.writeUInt32LE(samples.length,40)
  return Buffer.concat([header,samples])
}
module.exports = {
  train: {
    'jetty-notes': ['The boat is due at the jetty on Friday. Please leave the gate open.\r\n'],
    'weather-page': ['<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Local weather</title></head><body><h1>Forecast</h1><p>Rain expected.</p></body></html>'],
    'inventory-js': ['export function lookup(items, key) {\n  return items.find(item => item.id === key)\n}\n'],
    'thermostat': [rows(12,i=>JSON.stringify({timestamp:1710000000+i,device:'room',temperature:20+i%4,status:'active'}))],
    'engine-events': [rows(12,i=>'2026-01-10T14:21:'+String(i).padStart(2,'0')+'Z INFO engine started request_id='+i)],
    'accelerometer': [Buffer.from(Array.from({length:512},(_,i)=>i%8===0?i>>3:0))],
    'synth-click': [wave(Buffer.from([255,192,160,144,136,132,130,129,128,128]))]
  },
  test: {
    'station-letter': ['Leave the parcels at the station by five. Thanks!\r\n'],
    'library-page': ['<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Library</title></head><body><h1>Hours</h1><p>Closed Sundays</p></body></html>'],
    'scores-js': ['export function total(scores) {\n  return scores.reduce((sum, score) => sum + score, 0)\n}\n'],
    'billing-py': ['def balance(records):\n    return sum(row.amount for row in records)\n'],
    'door-events': [1,8,100].map(n=>rows(n,i=>JSON.stringify({timestamp:1800000000+i,device:'front',status:i%2?'open':'closed'}))),
    'queue-log': [2,40].map(n=>rows(n,i=>'2026-12-05T06:30:'+String(i).padStart(2,'0')+'Z INFO queue drained entries='+i)),
    'adc': [Buffer.from(Array.from({length:4096},(_,i)=>i%2?0:(i*i>>4)&255))],
    'square-tone': [wave(Buffer.from(Array.from({length:2048},(_,i)=>i%32<16?48:208)))],
    'pixel-gif': [Buffer.from('47494638396101000100800000000000ffffff2c00000000010001000002024401003b','hex')],
    'noise': [noise(97,384),noise(16384,275)]
  }
}
