// Look for changes in byte values and in the differences between nearby
// bytes. All decisions are encoder-only. The packet stores actual lengths.
const WINDOW=512, STEP=256, MIN=1024
const LAGS=[0,1,2,3,4,8,12,16]

// Group literal values into ranges and differences into residues modulo 64.
// With 512 observations this is less sensitive to sparse counts than 256 bins.
function symbol(x,i,lag) {
  return lag ? (x[i]-x[i-lag])&63 : x[i]>>>2
}

// Move the cut to the highest scoring prefix under a two-region model.
// Positive weights indicate symbols more common in the left window.
function refine(x,centre,lag,weights) {
  let best=0, score=0, split=centre
  for (let i=centre-WINDOW;i<centre+WINDOW;i++) {
    score+=Math.sign(weights[symbol(x,i,lag)])
    if (score>best) {
      best=score
      split=i+1
    }
  }
  // A lag can shift the estimated transition a few bytes into a record.
  const aligned=Math.round(split/STEP)*STEP
  return Math.abs(split-aligned)<=8 ? aligned : split
}

function boundaries(x) {
  const peaks=[]
  const scores=new Int16Array(64)
  const weights=new Int16Array(64)
  for (let centre=MIN;centre<=x.length-MIN;centre+=STEP) {
    let best=0, lag=0
    for (const d of LAGS) {
      scores.fill(0)
      for (let i=centre-WINDOW;i<centre;i++) {
        scores[symbol(x,i,d)]++
        scores[symbol(x,i+WINDOW,d)]--
      }
      let distance=0
      for (let k=0;k<64;k++) distance+=Math.abs(scores[k])
      if (distance>best) {
        weights.set(scores)
        best=distance
        lag=d
      }
    }
    // Total variation distance must exceed 0.50. Keep the most distinct
    // changes first and bound the number of compression trials per region.
    if (best>WINDOW) {
      const at=refine(x,centre,lag,weights)
      if (at>=MIN && x.length-at>=MIN) peaks.push({at,best})
    }
  }
  const cuts=[]
  peaks.sort((a,b)=>b.best-a.best || a.at-b.at)
  for (const {at} of peaks) {
    if (cuts.every(c=>Math.abs(c-at)>=MIN)) cuts.push(at)
    if (cuts.length===8) break
  }
  return cuts.sort((a,b)=>a-b)
}
module.exports={boundaries}
