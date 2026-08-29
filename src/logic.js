// Pure logic used by Nothing. Extracted so the number/title/stats math is testable.
export function ordinal(n){
  const s=['th','st','nd','rd'], v=n%100;
  return n.toLocaleString('en-US')+(s[(v-20)%10]||s[v]||s[0]);
}
export function realFromRaw(raw, baseline){
  return Math.max(0, (Number(raw)||0) - baseline);
}
export function titleFor(n){
  return n>=5000?'Legend of the Void':n>=1000?'Nothing Incarnate':n>=500?'Devout Clicker':
         n>=200?'Committed':n>=50?'Repeat Offender':n>=10?'Curious':n>=1?'Initiate':'';
}

// ---- click-log stats ----
// A click-log is stored compactly as buckets: { "YYYY-MM-DD|HH": count, ... } in local time.
// This keeps storage tiny (max 24 keys/day) even for millions of clicks, vs storing each timestamp.

// Build the bucket key for a Date in the user's local time.
export function bucketKey(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  const h=String(d.getHours()).padStart(2,'0');
  return `${y}-${m}-${day}|${h}`;
}
export function dayKey(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

// Add n clicks at time `d` into buckets object (mutates + returns).
export function addClicks(buckets, n, d){
  const k=bucketKey(d);
  buckets[k]=(buckets[k]||0)+n;
  return buckets;
}

// Total across all buckets.
export function totalClicks(buckets){
  let t=0; for(const k in buckets) t+=buckets[k]; return t;
}

// Clicks on a given day (Date).
export function clicksOnDay(buckets, d){
  const prefix=dayKey(d)+'|';
  let t=0; for(const k in buckets){ if(k.startsWith(prefix)) t+=buckets[k]; } return t;
}

// Clicks in a given hour (Date).
export function clicksInHour(buckets, d){
  return buckets[bucketKey(d)]||0;
}

// Series: clicks per hour-of-day (0..23), summed across ALL days — the "screen time" shape.
export function byHourOfDay(buckets){
  const out=new Array(24).fill(0);
  for(const k in buckets){
    const hh=Number(k.split('|')[1]);
    if(hh>=0&&hh<24) out[hh]+=buckets[k];
  }
  return out;
}

// Series: clicks per day for the last `days` days ending at `today` (Date).
// Returns [{day:'YYYY-MM-DD', count}] oldest->newest.
export function byDay(buckets, today, days){
  const out=[];
  for(let i=days-1;i>=0;i--){
    const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-i);
    out.push({ day: dayKey(d), count: clicksOnDay(buckets,d) });
  }
  return out;
}

// Peak hour-of-day (returns {hour, count}); ties -> earliest hour.
export function peakHour(buckets){
  const arr=byHourOfDay(buckets);
  let best=0;
  for(let h=1;h<24;h++){ if(arr[h]>arr[best]) best=h; }
  return { hour: best, count: arr[best] };
}
